import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CleanText } from '../../../common/security/clean-text.util';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateConversationDto {
  @ApiPropertyOptional({ description: 'Identifiant de session anonyme existant' })
  @IsOptional()
  @IsUUID()
  sessionId?: string;

  @ApiPropertyOptional({ enum: ['auto', 'darija_ar', 'darija_arabizi', 'ar', 'fr'] })
  @IsOptional()
  @IsIn(['auto', 'darija_ar', 'darija_arabizi', 'ar', 'fr'])
  preferredLang?: string;
}

export class SendMessageDto {
  @ApiProperty({ example: 'ch7al khass wra9 l 3a9d zdiyad?' })
  @CleanText()
  @IsString()
  @MinLength(2)
  @MaxLength(2000)
  content!: string;

  @ApiPropertyOptional({ enum: ['auto', 'darija_ar', 'darija_arabizi', 'ar', 'fr'] })
  @IsOptional()
  @IsIn(['auto', 'darija_ar', 'darija_arabizi', 'ar', 'fr'])
  preferredLang?: string;
}