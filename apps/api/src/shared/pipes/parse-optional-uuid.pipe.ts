import { PipeTransform, Injectable, BadRequestException } from '@nestjs/common';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class ParseOptionalUUIDPipe implements PipeTransform<string | undefined, string | undefined> {
  transform(value: string | undefined): string | undefined {
    if (value === undefined || value === null || value === '') return undefined;
    if (!UUID_REGEX.test(value)) {
      throw new BadRequestException(`Valor '${value}' não é um UUID válido`);
    }
    return value;
  }
}

@Injectable()
export class ParseOptionalDatePipe implements PipeTransform<string | undefined, Date | undefined> {
  transform(value: string | undefined): Date | undefined {
    if (value === undefined || value === null || value === '') return undefined;
    const date = new Date(value);
    if (isNaN(date.getTime())) {
      throw new BadRequestException(`Valor '${value}' não é uma data válida`);
    }
    return date;
  }
}

@Injectable()
export class ParsePositiveNumberPipe implements PipeTransform<string | undefined, number | undefined> {
  transform(value: string | undefined): number | undefined {
    if (value === undefined || value === null || value === '') return undefined;
    const num = Number(value);
    if (isNaN(num) || num < 0) {
      throw new BadRequestException(`Valor '${value}' deve ser um número positivo`);
    }
    return num;
  }
}
