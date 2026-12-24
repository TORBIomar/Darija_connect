import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { AdminKeyGuard } from '../../common/guards/admin-key.guard';
import { AnalyticsService } from './analytics.service';

@ApiTags('Analytics')
@ApiSecurity('admin-key')
@UseGuards(AdminKeyGuard)
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Indicateurs anonymises reels (langues, taux source, latences)' })
  getOverview() {
    return this.analytics.getOverview();
  }
}