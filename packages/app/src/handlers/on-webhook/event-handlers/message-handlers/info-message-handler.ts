import type { Message } from '@lightweight-clients/telegram-bot-api-lightweight-client';
import { sendMessage, sendPhoto } from '@lightweight-clients/telegram-bot-api-lightweight-client';

import { getTenraiAnimePoster } from '../../../../api-clients/cached-tenrai-client';
import { getShikiAnimeInfo } from '../../../../api-clients/cached-shikimori-client';
import { assert } from '../../../../shared/helpers/assert';
import { logger } from '../../../../shared/logger';
import { Texts } from '../../../../shared/telegram/texts';
import { DubsCommandDto, InfoCommandDto, RelatedCommandDto } from '../../command-dtos';
import type { MessageHandler } from '../query-handler';

const canHandle = (message: Message): boolean => message.text?.startsWith(InfoCommandDto.Command) ?? false;

const handler: MessageHandler = async (message) => {
  if (!message.text || !message.chat?.id) {
    throw new Error('Info message is missing text or chat ID');
  }

  logger.info('Handling info message', message.text);

  const commandDto = InfoCommandDto.fromPayload(message.text) as InfoCommandDto;
  logger.info('Parsed command', commandDto);
  if (!commandDto) {
    logger.warn('Failed to deserialize command', message.text);
    return;
  }

  const anime = await getShikiAnimeInfo(commandDto.myAnimeListId);
  logger.info('Anime info', anime);
  if (!anime) {
    logger.error('Anime not found');
    await sendMessage({
      chat_id: message.chat.id,
      text: Texts.Search__NoResultsInLoan,
    });
    return;
  }

  const caption = [
    Texts.AnimeDescription__Name.replaceAll('%1', anime.russian || anime.name),
    anime.airedOn && Texts.AnimeDescription__AiredOn.replaceAll('%1', anime.airedOn.year?.toString() || ''),
    anime.genres && Texts.AnimeDescription__Genres.replaceAll('%1', anime.genres.map((g) => g.russian).join(', ')),
    Texts.AnimeDescription__Links.replaceAll('%1', anime.id.toString()),
  ]
    .filter(Boolean)
    .join('\n');

  const poster = anime.poster?.originalUrl || (await getTenraiAnimePoster(commandDto.myAnimeListId));
  const replyMarkup = {
    inline_keyboard: [
      [
        {
          text: Texts.Button__Watch,
          switch_inline_query_current_chat: new DubsCommandDto(anime.id).toString(),
        },
        {
          text: Texts.Button__Franchise,
          switch_inline_query_current_chat: new RelatedCommandDto(anime.id).toString(),
        },
      ],
    ],
  };

  let photoSent = false;
  if (poster) {
    try {
      const result = await sendPhoto({
        chat_id: message.chat.id,
        photo: poster,
        caption,
        parse_mode: 'HTML',
        reply_markup: replyMarkup,
      });
      photoSent = result.ok;
      if (!result.ok) logger.warn('Failed to send anime poster', result);
    } catch (error) {
      logger.warn('Failed to send anime poster', error);
    }
  }

  if (!photoSent) {
    const result = await sendMessage({
      chat_id: message.chat.id,
      text: caption,
      parse_mode: 'HTML',
      reply_markup: replyMarkup,
    });
    assert(result.ok, () => JSON.stringify(result));
  }

  logger.info('Info message sent');
};

export const infoMessageHandler = {
  canHandle,
  handler,
};
