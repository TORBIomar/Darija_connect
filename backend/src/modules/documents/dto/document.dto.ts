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

export class IngestFileMetaDto {
  @ApiProperty()
  @IsUUID()
  sourceId!: string;

  @ApiProperty()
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
  @IsString()
  @MinLength(50)
  @MaxLength(100000)
  content!: string;

  @ApiPropertyOptional({ enum: ['text/plain', 'text/html'], default: 'text/plain' })
  @IsOptional()
  @IsIn(['text/plain', 'text/html'])
  mimeType?: 'text/plain' | 'text/html';
}

export class ExplainTextDto {
  @ApiProperty({ description: 'Texte du document administratif public a expliquer' })
  @IsString()
  @MinLength(20)
  @MaxLength(30000)
  content!: string;

  @ApiPropertyOptional({ enum: ['darija_ar', 'ar', 'fr'], default: 'darija_ar' })
  @IsOptional()
  @IsIn(['darija_ar', 'ar', 'fr'])
  targetLang?: 'darija_ar' | 'ar' | 'fr';

  @ApiPropertyOptional({ description: 'Question specifique sur le document' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  question?: string;
}