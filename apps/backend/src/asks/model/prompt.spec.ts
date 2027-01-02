import Anthropic from '@anthropic-ai/sdk';
import { ConfigService } from '@nestjs/config';
import { AnthropicModel } from './anthropic.model';
import type { AskInput } from './ask-model';
import { CloudflareModel } from './cloudflare.model';
import { SYSTEM, userPrompt } from './prompt';

/** 타입이 막는 값까지 일부러 얹어, 실려 와도 나가지 않는지 본다 */
const input = {
  bookTitle: '비밀 제목',
  author: '비밀 저자',
  page: 9173,
  sentences: [
    { text: 'She brushed it off.', picks: ['brushed it off'] },
    {
      text: '안개가 자욱했다.',
      picks: ['자욱했다'],
      knownTranslation: '안개가 잔뜩 끼어 있었다.',
    },
  ],
} as AskInput;

const expectNoSource = (sent: string) => {
  expect(sent).toContain('She brushed it off.');
  expect(sent).not.toMatch(/비밀 제목|비밀 저자|9173|출처:/);
};

describe('모델에 보내는 것', () => {
  afterEach(() => jest.restoreAllMocks());

  it('문장과 고른 표현, 이미 있는 번역뿐이다', () => {
    expect(userPrompt(input)).toBe(
      [
        '[문장 1]\nShe brushed it off.\n고른 표현:\n- brushed it off',
        '[문장 2] (번역 생략)\n안개가 자욱했다.\n이미 있는 번역:\n안개가 잔뜩 끼어 있었다.\n고른 표현:\n- 자욱했다',
      ].join('\n\n'),
    );
  });

  it('붙박이 지시도 제목이나 저자가 온다고 말하지 않는다', () => {
    expect(SYSTEM).not.toMatch(/제목|저자|지은이|출처|쪽수/);
  });

  it('Cloudflare 요청에 책의 제목·저자·쪽수가 없다', async () => {
    const send = jest.fn<Promise<Response>, Parameters<typeof fetch>>(() =>
      Promise.resolve(new Response('{}', { status: 500 })),
    );
    const config = { get: () => '시험' } as unknown as ConfigService;
    await expect(
      new CloudflareModel(config, send).answer(input),
    ).rejects.toThrow();
    expectNoSource(send.mock.calls[0][1]?.body as string);
  });

  it('Anthropic 요청에 책의 제목·저자·쪽수가 없다', async () => {
    const parse = jest
      .spyOn(Anthropic.Messages.prototype, 'parse')
      .mockRejectedValue(new Error('시험'));
    const config = { get: () => '시험' } as unknown as ConfigService;
    await expect(new AnthropicModel(config).answer(input)).rejects.toThrow();
    expectNoSource(JSON.stringify(parse.mock.calls[0]));
  });
});
