import { UnprocessableEntityException, ValidationError } from '@nestjs/common';

/**
 * Превращает ошибки class-validator в единый конверт 422 validation_failed
 * (specs/02-api.md), вместо стандартного 400 от ValidationPipe.
 */
export function validationExceptionFactory(
  errors: ValidationError[],
): UnprocessableEntityException {
  const messages: string[] = [];

  const collect = (list: ValidationError[]): void => {
    for (const error of list) {
      if (error.constraints) {
        messages.push(...Object.values(error.constraints));
      }
      if (error.children && error.children.length > 0) {
        collect(error.children);
      }
    }
  };
  collect(errors);

  return new UnprocessableEntityException({
    error: 'validation_failed',
    message: messages[0] ?? 'Ошибка валидации запроса',
    details: { fields: messages },
  });
}
