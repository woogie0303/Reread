import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentReader } from '../common/current-reader.decorator';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { ObjectIdPipe } from '../common/object-id.pipe';
import { TimeZone } from '../common/time-zone';
import { BookSearchService } from './book-search.service';
import { BooksService } from './books.service';
import {
  CreateBookDto,
  ListBooksQuery,
  SearchBooksQuery,
  UpdateBookDto,
} from './dto/book.dto';
import { Throttle } from '@nestjs/throttler';
import { RATE_LIMIT } from '../common/rate-limit';

@Controller('books')
@UseGuards(JwtAuthGuard)
export class BooksController {
  constructor(
    private readonly books: BooksService,
    private readonly search: BookSearchService,
  ) {}

  /** :id보다 먼저 선언돼 있어야 한다 — 나중에 두면 'search'가 id로 잡힌다 */
  @Throttle({ default: RATE_LIMIT.search })
  @Get('search')
  searchBooks(@Query() query: SearchBooksQuery) {
    return this.search.search(query.q);
  }

  @Post()
  create(@CurrentReader() readerId: string, @Body() dto: CreateBookDto) {
    return this.books.create(readerId, dto);
  }

  @Get()
  list(@CurrentReader() readerId: string, @Query() query: ListBooksQuery) {
    return this.books.list(readerId, query);
  }

  @Get(':id')
  find(
    @CurrentReader() readerId: string,
    @Param('id', ObjectIdPipe) id: string,
  ) {
    return this.books.find(readerId, id);
  }

  @Patch(':id')
  update(
    @CurrentReader() readerId: string,
    @Param('id', ObjectIdPipe) id: string,
    @Body() dto: UpdateBookDto,
    @TimeZone() zone: string,
  ) {
    return this.books.update(readerId, id, dto, zone);
  }

  @Post(':id/finish')
  @HttpCode(200)
  finish(
    @CurrentReader() readerId: string,
    @Param('id', ObjectIdPipe) id: string,
  ) {
    return this.books.finish(readerId, id);
  }

  @Post(':id/stop')
  @HttpCode(200)
  stop(
    @CurrentReader() readerId: string,
    @Param('id', ObjectIdPipe) id: string,
  ) {
    return this.books.stop(readerId, id);
  }

  @Post(':id/resume')
  @HttpCode(200)
  resume(
    @CurrentReader() readerId: string,
    @Param('id', ObjectIdPipe) id: string,
  ) {
    return this.books.resume(readerId, id);
  }

  @Post(':id/reread')
  @HttpCode(200)
  reread(
    @CurrentReader() readerId: string,
    @Param('id', ObjectIdPipe) id: string,
  ) {
    return this.books.reread(readerId, id);
  }

  /** 문장·질문·쪽수까지 함께 지운다. 읽은 날은 남는다. */
  @Delete(':id')
  remove(
    @CurrentReader() readerId: string,
    @Param('id', ObjectIdPipe) id: string,
  ) {
    return this.books.remove(readerId, id);
  }
}
