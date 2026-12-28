import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentReader } from '../common/current-reader.decorator';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TimeZone } from '../common/time-zone';
import { PlaceItemDto, SpotDto } from './dto/garden.dto';
import { GardenService } from './garden.service';

/** 읽은 날마다 생기는 씨앗으로 물건을 하나씩 놓는 마당 */
@Controller('garden')
@UseGuards(JwtAuthGuard)
export class GardenController {
  constructor(private readonly garden: GardenService) {}

  @Get()
  view(@CurrentReader() readerId: string, @TimeZone() zone: string) {
    return this.garden.view(readerId, zone);
  }

  /** 놓은 뒤의 마당 전체를 준다. 못 놓으면 409에 까닭(`reason`)과 지금 마당(`garden`)이다. */
  @Post('items')
  @HttpCode(200)
  place(
    @CurrentReader() readerId: string,
    @Body() dto: PlaceItemDto,
    @TimeZone() zone: string,
  ) {
    return this.garden.place(readerId, dto, zone);
  }

  @Patch('shelf')
  moveShelf(
    @CurrentReader() readerId: string,
    @Body() dto: SpotDto,
    @TimeZone() zone: string,
  ) {
    return this.garden.moveShelf(readerId, dto, zone);
  }

  /** 옮기기와 돌리기 */
  @Patch('items/:id')
  move(
    @CurrentReader() readerId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SpotDto,
    @TimeZone() zone: string,
  ) {
    return this.garden.move(readerId, id, dto, zone);
  }
}
