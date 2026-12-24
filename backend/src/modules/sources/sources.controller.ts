import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { AdminKeyGuard } from '../../common/guards/admin-key.guard';
import { CreateSourceDto, UpdateSourceDto } from './dto/source.dto';
import { SourcesService } from './sources.service';

@ApiTags('Sources')
@Controller()
export class SourcesController {
  constructor(private readonly sources: SourcesService) {}

  @Get('sources')
  @ApiOperation({ summary: 'Liste les sources officielles verifiees' })
  listPublic() {
    return this.sources.listPublic();
  }

  @Get('admin/sources')
  @UseGuards(AdminKeyGuard)
  @ApiSecurity('admin-key')
  @ApiOperation({ summary: 'Liste toutes les sources (admin)' })
  listAdmin() {
    return this.sources.listAllAdmin();
  }

  @Post('admin/sources')
  @UseGuards(AdminKeyGuard)
  @ApiSecurity('admin-key')
  @ApiOperation({ summary: 'Ajoute une source officielle (admin)' })
  create(@Body() dto: CreateSourceDto) {
    return this.sources.create(dto);
  }

  @Patch('admin/sources/:id')
  @UseGuards(AdminKeyGuard)
  @ApiSecurity('admin-key')
  @ApiOperation({ summary: 'Met a jour ou valide une source (admin)' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSourceDto,
  ) {
    return this.sources.update(id, dto);
  }

  @Delete('admin/sources/:id')
  @UseGuards(AdminKeyGuard)
  @ApiSecurity('admin-key')
  @ApiOperation({ summary: 'Supprime une source et ses documents (admin)' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.sources.remove(id);
  }
}