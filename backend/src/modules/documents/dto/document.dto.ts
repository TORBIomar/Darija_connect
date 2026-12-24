import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { CleanText } from '../../../common/security/clean-text.util';

export class IngestFileMetaDto {
  @ApiProperty()
  @IsUUID()
  sourceId!: string;

  @ApiProperty()
  @CleanText()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional({ enum: ['fr', 'ar', 'darija_ar'], default: 'fr' })
  @IsOptional()
  @IsIn(['fr', 'ar', 'darija_ar'])
  language?: 'fr' | 'ar' | 'darija_ar';

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  sourceUpdatedAt?: string;
}

export class IngestTextDto extends IngestFileMetaDto {
  @ApiProperty({ description: 'Contenu textuel ou HTML officiel verifie' })
  @CleanText()
  @IsString()
  @MinLength(50)
  @MaxLength(100000)
  content!: string;

  @ApiPropertyOptional({ enum: ['text/plain', 'text/html'], default: 'text/plain' })
  @IsOptional()
  @IsIn(['text/plain', 'text/html'])
  mimeType?: 'text/plain' | 'text/html';
}

export const EXPLAIN_LANGUAGES = [
  'darija_ar',
  'darija_arabizi',
  'ar',
  'fr',
] as const;
export const MIN_EXPLAIN_LENGTH = 20;

export type ExplainLanguage = (typeof EXPLAIN_LANGUAGES)[number];

export class ExplainFileDto {
  @ApiPropertyOptional({ enum: EXPLAIN_LANGUAGES, default: 'darija_ar' })
  @IsOptional()
  @IsIn(EXPLAIN_LANGUAGES)
  targetLang?: ExplainLanguage;

  @ApiPropertyOptional({ description: 'Question specifique sur le document' })
  @IsOptional()
  @CleanText()
  @IsString()
  @MaxLength(500)
  question?: string;
}

export class ExplainTextDto extends ExplainFileDto {
  @ApiProperty({ description: 'Texte du document administratif public a expliquer' })
  @CleanText()
  @IsString()
  @MinLength(MIN_EXPLAIN_LENGTH)
  @MaxLength(30000)
  content!: string;
}
