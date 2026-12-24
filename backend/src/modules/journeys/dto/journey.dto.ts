import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CleanText } from '../../../common/security/clean-text.util';

export class GenerateJourneyDto {
  @ApiProperty({ example: 'Comment obtenir une copie integrale acte de naissance ?' })
  @CleanText()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  query!: string;

  @ApiPropertyOptional({ enum: ['auto', 'darija_ar', 'darija_arabizi', 'ar', 'fr'], default: 'auto' })
  @IsOptional()
  @IsIn(['auto', 'darija_ar', 'darija_arabizi', 'ar', 'fr'])
  targetLang?: string;
}
