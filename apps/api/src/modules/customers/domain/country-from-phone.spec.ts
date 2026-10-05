import { countryFromPhone } from './country-from-phone';

describe('countryFromPhone', () => {
  it.each([
    ['5511987654321', 'Brasil'],
    ['351918990098', 'Portugal'],
    ['17864129628', 'Estados Unidos'],
    ['447415286838', 'Reino Unido'],
    ['244923456789', 'Angola'],
    ['819017241803', 'Japão'],
    ['+55 (41) 99123-4567', 'Brasil'],
  ])('%s -> %s', (phone, country) => {
    expect(countryFromPhone(phone)).toBe(country);
  });

  it('celular brasileiro antigo, sem o 9, ainda é Brasil (DDI de um país só)', () => {
    expect(countryFromPhone('554198290100')).toBe('Brasil');
  });

  it.each(['41991234567', '4332345678', '81999555214'])('número brasileiro sem o 55 (%s) fica sem país, em vez de virar Suíça/Áustria/Japão', (phone) => {
    expect(countryFromPhone(phone)).toBeNull();
  });

  it('DDI compartilhado com número inválido fica sem país', () => {
    // +1 é EUA, Canadá e Caribe; número inválido não diz qual.
    expect(countryFromPhone('11234567890')).toBeNull();
  });

  it('vazio ou curto demais fica sem país', () => {
    expect(countryFromPhone(null)).toBeNull();
    expect(countryFromPhone('')).toBeNull();
    expect(countryFromPhone('12345')).toBeNull();
  });
});
