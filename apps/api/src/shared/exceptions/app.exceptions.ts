import { HttpException, HttpStatus } from '@nestjs/common';

export class ResourceNotFoundException extends HttpException {
  constructor(resource: string, id?: string) {
    const message = id
      ? `${resource} com id '${id}' não encontrado`
      : `${resource} não encontrado`;
    super({ statusCode: HttpStatus.NOT_FOUND, error: 'Not Found', message }, HttpStatus.NOT_FOUND);
  }
}

export class ResourceConflictException extends HttpException {
  constructor(message: string) {
    super({ statusCode: HttpStatus.CONFLICT, error: 'Conflict', message }, HttpStatus.CONFLICT);
  }
}

export class ForbiddenOperationException extends HttpException {
  constructor(message = 'Operação não permitida') {
    super({ statusCode: HttpStatus.FORBIDDEN, error: 'Forbidden', message }, HttpStatus.FORBIDDEN);
  }
}

export class InvalidOperationException extends HttpException {
  constructor(message: string) {
    super(
      { statusCode: HttpStatus.UNPROCESSABLE_ENTITY, error: 'Unprocessable Entity', message },
      HttpStatus.UNPROCESSABLE_ENTITY,
    );
  }
}

export class ExternalServiceException extends HttpException {
  constructor(service: string, detail?: string) {
    const message = detail
      ? `Erro no serviço externo '${service}': ${detail}`
      : `Erro ao comunicar com o serviço '${service}'`;
    super(
      { statusCode: HttpStatus.BAD_GATEWAY, error: 'Bad Gateway', message },
      HttpStatus.BAD_GATEWAY,
    );
  }
}
