import { Controller, Post, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

@ApiTags('Voice (Bonus)')
@Controller('voice')
export class VoiceController {
  constructor(private readonly config: ConfigService) {}

  @Post('transcribe')
  @ApiOperation({ summary: "Point d'extension STT Darija (desactive par defaut)" })
  transcribe() {
    if (this.config.get<string>('VOICE_ENABLED') !== 'true') {
      throw new ServiceUnavailableException(
        "Assistant vocal desactive (VOICE_ENABLED=false). Configurez un fournisseur STT cote serveur pour l'activer.",
      );
    }
    throw new ServiceUnavailableException(
      'Aucun fournisseur STT connecte dans cette instance.',
    );
  }

  @Post('synthesize')
  @ApiOperation({ summary: "Point d'extension TTS AR/FR (desactive par defaut)" })
  synthesize() {
    if (this.config.get<string>('VOICE_ENABLED') !== 'true') {
      throw new ServiceUnavailableException(
        'Synthese vocale desactivee (VOICE_ENABLED=false).',
      );
    }
    throw new ServiceUnavailableException(
      'Aucun fournisseur TTS connecte dans cette instance.',
    );
  }
}