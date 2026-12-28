import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';

import { api, ApiError, isUnreachable } from '@/shared/api/client';
import type { FinishedRead, Garden, GardenRefusal, Spot } from '../model/types';
import { gardenKey } from './keys';

/** 저장이 남았는지는 이 열쇠로 묻는다(`useIsMutating`) */
export const SAVING = ['garden-save'];
/** 책장은 물건이 아니지만 옮기는 일은 같다 */
export const SHELF_ID = 'shelf';

export type Placing = Spot & {
  /** 앱이 물건마다 새로 만든다. 다시 보낼 때도 같은 값이라 두 번 놓이지 않는다 */
  id: string;
  kind: string;
  price: number;
  book?: FinishedRead;
};
export type Moving = Spot & { id: string };
type Options = { onError?: (error: Error) => void };

const refusalOf = (error: unknown) =>
  error instanceof ApiError && error.status === 409
    ? (error.body as GardenRefusal | undefined)
    : undefined;

/** 잠깐 못 닿은 것만 다시 보낸다. 몇 번을 보내도 결과가 같은 요청들이다 */
const again = (count: number, error: Error) =>
  count < 2 && (isUnreachable(error) || refusalOf(error)?.reason === 'busy');

/**
 * 마당을 저장하는 일은 한 번에 하나씩, 부른 차례대로 간다(`scope`). 화면은 먼저 바꾸고,
 * 서버의 답은 **남은 저장이 없을 때만** 덮어쓴다 — 앞 답으로 덮으면 그사이 옮긴 물건이
 * 제자리로 튄다. 못 닿았으면 다시 받고, 그것도 안 되면 바꾸기 전으로 돌린다.
 */
function savings<V>(
  client: QueryClient,
  change: (garden: Garden, input: V) => Garden,
  undo: (garden: Garden, before: Garden, input: V) => Garden,
  options: Options,
) {
  const isLast = () => client.isMutating({ mutationKey: SAVING }) === 1;
  const read = () => client.getQueryData<Garden>(gardenKey);
  return {
    mutationKey: SAVING,
    scope: { id: SAVING[0] },
    retry: again,
    onMutate: async (input: V) => {
      const before = read();
      if (before) client.setQueryData(gardenKey, change(before, input));
      await client.cancelQueries({ queryKey: gardenKey });
      return { before };
    },
    onSuccess: (garden: Garden) => {
      if (isLast()) client.setQueryData(gardenKey, garden);
    },
    onError: (
      error: Error,
      input: V,
      context: { before: Garden | undefined } | undefined,
    ) => {
      const theirs = refusalOf(error)?.garden;
      const now = read();
      if (theirs && isLast()) client.setQueryData(gardenKey, theirs);
      else if (now && context?.before)
        client.setQueryData(gardenKey, undo(now, context.before, input));
      if (!theirs && isLast())
        void client.invalidateQueries({ queryKey: gardenKey });
      options.onError?.(error);
    },
  };
}

/** 고른 물건을 놓는다. 씨앗과 오늘 몫은 바로 줄어 보이고, 땅의 크기는 서버의 답을 기다린다. */
export function usePlaceItem(options: Options = {}) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: Placing) =>
      api<Garden>('/garden/items', {
        method: 'POST',
        body,
        timeoutMs: 15_000,
      }),
    ...savings<Placing>(
      client,
      (garden, { price, ...item }) => ({
        ...garden,
        seeds: garden.seeds - price,
        placedToday: garden.placedToday || !item.book,
        houses: garden.houses.filter((house) => !sameRead(house, item.book)),
        items: [...garden.items, { ...item, placedOn: garden.today }],
      }),
      (garden, before, { id, price, book }) => ({
        ...garden,
        seeds: garden.seeds + price,
        placedToday: before.placedToday,
        houses: book ? before.houses : garden.houses,
        items: garden.items.filter((item) => item.id !== id),
      }),
      options,
    ),
  });
}

/** 옮기기와 돌리기. 책장이면 `id`가 `SHELF_ID`다. */
export function useMovePiece(options: Options = {}) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...spot }: Moving) =>
      api<Garden>(id === SHELF_ID ? '/garden/shelf' : `/garden/items/${id}`, {
        method: 'PATCH',
        body: spot,
        timeoutMs: 15_000,
      }),
    ...savings<Moving>(
      client,
      moveTo,
      (garden, before, { id }) => {
        const was =
          id === SHELF_ID
            ? before.shelf
            : before.items.find((item) => item.id === id);
        return was
          ? moveTo(garden, { id, x: was.x, z: was.z, turn: was.turn })
          : garden;
      },
      options,
    ),
  });
}

function moveTo(garden: Garden, { id, ...spot }: Moving): Garden {
  if (id === SHELF_ID) return { ...garden, shelf: spot };
  return {
    ...garden,
    items: garden.items.map((item) =>
      item.id === id ? { ...item, ...spot } : item,
    ),
  };
}

const sameRead = (a: FinishedRead, b: FinishedRead | undefined) =>
  a.bookId === b?.bookId && a.read === b.read;
