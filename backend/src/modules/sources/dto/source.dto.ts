import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateSourceDto {
  @ApiProperty({ example: 'Portail National des Procedures Administratives' })
  @IsString()
  @MinLength(3)
  @MaxLength(180)
  name!: string;

  @ApiProperty({ example: "Ministere de l'Interieur" })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  organization!: string;

  @ApiProperty({ example: 'https://www.idarati.ma' })
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(500)
  officialUrl!: string;

  @ApiProperty({ enum: ['etat_civil', 'documents_courants', 'orientation'] })
  @IsIn(['etat_civil', 'documents_courants', 'orientation'])
  domain!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  verified?: boolean;
}

export class UpdateSourceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(180)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  organization?: string;

  @ApiPropertyOptional({ enum: ['etat_civil', 'documents_courants', 'orientation'] })
  @IsOptional()
  @IsIn(['etat_civil', 'documents_courants', 'orientation'])
  domain?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  verified?: boolean;
}