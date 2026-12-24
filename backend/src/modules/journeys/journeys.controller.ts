import { Body, Controller, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { GenerateJourneyDto } from './dto/journey.dto';
import { JourneysService } from './journeys.service';

@ApiTags('Journeys')
@Controller('journeys')
export class JourneysController {
  constructor(private readonly journeys: JourneysService) {}

  @Post('generate')
  @Throttle({ default: { limit: 12, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Genere une checklist de demarche administrative depuis les sources verifiees',
  })
  generate(@Body() dto: GenerateJourneyDto) {
    return this.journeys.generate(dto.query, dto.targetLang);
  }
}