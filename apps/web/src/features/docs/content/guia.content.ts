/**
 * ARQUIVO GERADO — NÃO EDITAR À MÃO.
 *
 * Fonte: docs/_build/guia.template.html
 * Gerador: docs/_build/gerar-conteudo-docs.js
 *
 * Para mudar o texto do guia, edite o TEMPLATE e rode:
 *   cd docs/_build && node gerar-conteudo-docs.js
 *
 * Isso mantém a rota /docs, o GUIA_DE_USO.html e o GUIA_DE_USO.docx com o mesmo
 * conteúdo. Editar aqui faz a página divergir das outras duas versões na primeira
 * regeneração — o arquivo é sobrescrito inteiro.
 */
import { Guia } from '../types/guia.types';

export const GUIA: Guia = {
  "titulo": "Guia de uso do TradeScore",
  "abertura": "Como cobrar, negociar e dar baixa no dia a dia — na ordem em que o trabalho acontece, com a tela ao lado de cada passo.",
  "versao": "1.3",
  "selos": [
    "Uso interno · TradeStars",
    "Operador · Gestor · Administrador · Dev",
    "50 telas",
    "Contém regras que mexem em dinheiro — leia as caixas laranja"
  ],
  "grupos": [
    {
      "nome": "Começando",
      "secoes": [
        "s1",
        "s2",
        "s3"
      ]
    },
    {
      "nome": "O trabalho do dia",
      "secoes": [
        "s4",
        "s5",
        "s6",
        "s7"
      ]
    },
    {
      "nome": "Acompanhar",
      "secoes": [
        "s8",
        "s9",
        "s10"
      ]
    },
    {
      "nome": "Administrar",
      "secoes": [
        "s11",
        "s12"
      ]
    },
    {
      "nome": "Consulta",
      "secoes": [
        "s13",
        "s14"
      ]
    }
  ],
  "secoes": [
    {
      "id": "s1",
      "numero": "01",
      "titulo": "Para que serve o sistema",
      "blocos": [
        {
          "t": "resumo",
          "texto": [
            {
              "t": "texto",
              "v": "O TradeScore é onde a TradeStars cobra e renegocia dívida de aluno. Ele existe para tirar da planilha e da memória quatro perguntas que a cobrança precisa responder todo dia."
            }
          ]
        },
        {
          "t": "lista",
          "ordenada": false,
          "itens": [
            [
              {
                "t": "forte",
                "v": "Quem deve, quanto, e desde quando"
              },
              {
                "t": "texto",
                "v": " — com multa e juros já calculados."
              }
            ],
            [
              {
                "t": "forte",
                "v": "O que foi oferecido"
              },
              {
                "t": "texto",
                "v": " — qual proposta, por quem, com quanto de desconto."
              }
            ],
            [
              {
                "t": "forte",
                "v": "Se o dinheiro entrou"
              },
              {
                "t": "texto",
                "v": " — qual cobrança foi paga, por qual meio."
              }
            ],
            [
              {
                "t": "forte",
                "v": "Quanto cada operador recuperou"
              },
              {
                "t": "texto",
                "v": " — e quanto isso rende de comissão."
              }
            ]
          ]
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "texto",
              "v": "Tudo gira em torno de uma sequência só. Vale decorar, porque o guia inteiro segue ela:"
            }
          ]
        },
        {
          "t": "tabela",
          "matriz": false,
          "cabecalho": [
            [
              {
                "t": "texto",
                "v": "Etapa"
              }
            ],
            [
              {
                "t": "texto",
                "v": "O que é"
              }
            ],
            [
              {
                "t": "texto",
                "v": "Onde vive"
              }
            ]
          ],
          "linhas": [
            [
              [
                {
                  "t": "forte",
                  "v": "Dívida"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "O que o aluno contratou e não pagou, dividido em parcelas."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "No perfil do aluno"
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Negociação"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "O acordo: quais parcelas, com quanto de desconto, em quantas vezes."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Gestão de Negociações"
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Cobrança"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "O pedido de pagamento — um por forma de pagamento oferecida."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Dentro da negociação"
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Recuperado"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "O dinheiro que entrou. Vira comissão."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Comissões"
                }
              ]
            ]
          ]
        },
        {
          "t": "nota",
          "variante": "importante",
          "rotulo": "Importante",
          "corpo": [
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "Um aluno só aparece como inadimplente se tiver "
                },
                {
                  "t": "forte",
                  "v": "ao menos uma parcela vencida"
                },
                {
                  "t": "texto",
                  "v": ". Cadastrar o aluno sem dívida não o coloca na lista de cobrança — é a parcela vencida que faz isso."
                }
              ]
            }
          ]
        }
      ]
    },
    {
      "id": "s2",
      "numero": "02",
      "titulo": "Entrar no sistema",
      "blocos": [
        {
          "t": "resumo",
          "texto": [
            {
              "t": "texto",
              "v": "O acesso é pela sua conta corporativa. Não existe senha própria do TradeScore — se alguém pedir uma, desconfie."
            }
          ]
        },
        {
          "t": "passos",
          "itens": [
            [
              {
                "t": "texto",
                "v": "Abra o endereço do TradeScore no navegador."
              }
            ],
            [
              {
                "t": "texto",
                "v": "Clique em "
              },
              {
                "t": "forte",
                "v": "Entrar com Google"
              },
              {
                "t": "texto",
                "v": ". É o único botão da tela."
              }
            ],
            [
              {
                "t": "texto",
                "v": "Escolha sua conta corporativa na janela que abrir."
              }
            ],
            [
              {
                "t": "texto",
                "v": "A janela fecha sozinha e você cai no "
              },
              {
                "t": "forte",
                "v": "Dashboard"
              },
              {
                "t": "texto",
                "v": "."
              }
            ]
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-01.jpg",
          "alt": "Tela de login do TradeScore, com o logo e o botão Entrar com Google",
          "numero": "01",
          "legenda": [
            {
              "t": "forte",
              "v": "A tela de entrada."
            },
            {
              "t": "texto",
              "v": " Um botão só. Se você vê campos de usuário e senha, não é o TradeScore."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "subtitulo",
          "texto": "Quando não entra"
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "texto",
              "v": "Uma faixa vermelha aparece acima do botão, com a frase já dizendo o que fazer. As que você pode encontrar:"
            }
          ]
        },
        {
          "t": "tabela",
          "matriz": false,
          "cabecalho": [
            [
              {
                "t": "texto",
                "v": "A faixa diz"
              }
            ],
            [
              {
                "t": "texto",
                "v": "Significa"
              }
            ],
            [
              {
                "t": "texto",
                "v": "O que fazer"
              }
            ]
          ],
          "linhas": [
            [
              [
                {
                  "t": "texto",
                  "v": "\"Sem conexão com o serviço de acesso.\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Sua internet ou o serviço de login está fora."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Verifique a conexão e tente de novo."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"O navegador bloqueou a janela de acesso.\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "O pop-up foi bloqueado."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Libere as janelas pop-up para este endereço."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"Esta conta está desativada.\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Alguém desmarcou "
                },
                {
                  "t": "forte",
                  "v": "Usuário Ativo"
                },
                {
                  "t": "texto",
                  "v": " no seu cadastro."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Peça a um Administrador para reativar em "
                },
                {
                  "t": "forte",
                  "v": "Usuários"
                },
                {
                  "t": "texto",
                  "v": "."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"Muitas tentativas em pouco tempo.\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Proteção contra excesso de tentativas."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Aguarde alguns minutos."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"Este endereço não está autorizado…\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Você está num endereço que não é o oficial."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Confirme o endereço; se estiver certo, abra chamado com o TI."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"Usuário inativo ou não encontrado\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Sua conta corporativa entrou, mas não existe no TradeScore."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Peça a um Administrador para conferir seu cadastro."
                }
              ]
            ]
          ]
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "texto",
              "v": "E dois casos que "
            },
            {
              "t": "forte",
              "v": "não"
            },
            {
              "t": "texto",
              "v": " mostram faixa nenhuma:"
            }
          ]
        },
        {
          "t": "lista",
          "ordenada": false,
          "itens": [
            [
              {
                "t": "forte",
                "v": "Fechei a janela no meio."
              },
              {
                "t": "texto",
                "v": " Não é erro — nada aparece. Clique em "
              },
              {
                "t": "forte",
                "v": "Entrar com Google"
              },
              {
                "t": "texto",
                "v": " outra vez."
              }
            ],
            [
              {
                "t": "forte",
                "v": "Entrei, mas falta metade do menu."
              },
              {
                "t": "texto",
                "v": " Normal: o menu esconde o que seu perfil não acessa. Se faltar algo de que você precisa, peça o ajuste do seu perfil."
              }
            ]
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-02.jpg",
          "alt": "Tela de login exibindo a faixa vermelha de erro de autenticação",
          "numero": "02",
          "legenda": [
            {
              "t": "forte",
              "v": "Falha no acesso."
            },
            {
              "t": "texto",
              "v": " A faixa vermelha traz o motivo devolvido pelo acesso corporativo."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "nota",
          "variante": "dica",
          "rotulo": "Ao sair",
          "corpo": [
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "Use "
                },
                {
                  "t": "forte",
                  "v": "Sair"
                },
                {
                  "t": "texto",
                  "v": ", no fim do menu, sempre que deixar o computador acessível a outra pessoa. A tela mostra dado financeiro e pessoal de aluno."
                }
              ]
            }
          ]
        }
      ]
    },
    {
      "id": "s3",
      "numero": "03",
      "titulo": "Como se orientar na tela",
      "blocos": [
        {
          "t": "resumo",
          "texto": [
            {
              "t": "texto",
              "v": "Tudo se navega pelo menu da esquerda. O conteúdo abre à direita, e as telas de lista têm altura fixa: o cabeçalho e os filtros ficam parados, só a tabela rola."
            }
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-03.jpg",
          "alt": "Menu lateral expandido com todos os itens de navegação",
          "numero": "03",
          "legenda": [
            {
              "t": "forte",
              "v": "O menu."
            },
            {
              "t": "texto",
              "v": " Sua lista pode ser mais curta que esta — cada perfil vê só o que acessa."
            }
          ],
          "largura": 632,
          "altura": 2160
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "texto",
              "v": "A seta no rodapé do menu o encolhe para só ícones, quando você precisa de largura para uma tabela. Passe o mouse num ícone para ver o nome."
            }
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-04.jpg",
          "alt": "Menu lateral recolhido, exibindo apenas os ícones",
          "numero": "04",
          "legenda": [
            {
              "t": "forte",
              "v": "Menu recolhido."
            },
            {
              "t": "texto",
              "v": " Útil nas telas de muitas colunas, como Pagamentos do Mês."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "nota",
          "variante": "dica",
          "rotulo": "O sino",
          "corpo": [
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "No canto superior direito, sobre qualquer tela. É por ali que a liderança recebe pedido de aprovação de desconto e aviso de acordo fechado — ver a seção 10."
                }
              ]
            }
          ]
        }
      ]
    },
    {
      "id": "s4",
      "numero": "04",
      "titulo": "Encontrar quem deve",
      "blocos": [
        {
          "t": "acesso",
          "rotulo": "Quem acessa",
          "perfis": [
            {
              "nome": "Operador",
              "tem": true
            },
            {
              "nome": "Gestor",
              "tem": true
            },
            {
              "nome": "Administrador",
              "tem": true
            },
            {
              "nome": "Dev",
              "tem": true
            }
          ]
        },
        {
          "t": "resumo",
          "texto": [
            {
              "t": "texto",
              "v": "No menu, "
            },
            {
              "t": "forte",
              "v": "Inadimplentes"
            },
            {
              "t": "texto",
              "v": ". É a sua carteira: os alunos que você cadastrou, os com quem você já negocia, e os que ainda estão livres."
            }
          ]
        },
        {
          "t": "passos",
          "itens": [
            [
              {
                "t": "texto",
                "v": "Digite parte do "
              },
              {
                "t": "forte",
                "v": "nome, e-mail, telefone ou CPF"
              },
              {
                "t": "texto",
                "v": " na busca. A lista filtra enquanto você digita — não há botão de buscar."
              }
            ],
            [
              {
                "t": "texto",
                "v": "Clique no ícone de olho ("
              },
              {
                "t": "forte",
                "v": "Abrir Perfil"
              },
              {
                "t": "texto",
                "v": ") na linha do aluno."
              }
            ]
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-07.jpg",
          "alt": "Lista de inadimplentes com busca aplicada, mostrando status, valores e responsável",
          "numero": "05",
          "legenda": [
            {
              "t": "forte",
              "v": "A lista."
            },
            {
              "t": "texto",
              "v": " "
            },
            {
              "t": "etiqueta",
              "v": "Inadimplente",
              "cor": "vermelha"
            },
            {
              "t": "texto",
              "v": " tem parcela vencida, "
            },
            {
              "t": "etiqueta",
              "v": "Em Negociação",
              "cor": "laranja"
            },
            {
              "t": "texto",
              "v": " já tem acordo em andamento, "
            },
            {
              "t": "etiqueta",
              "v": "Adimplente",
              "cor": "verde"
            },
            {
              "t": "texto",
              "v": " não deve mais nada."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "nota",
          "variante": "importante",
          "rotulo": "Não achou o aluno?",
          "corpo": [
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "Confira duas coisas antes de concluir que ele não existe: se há filtro avançado aplicado (o ícone ao lado de "
                },
                {
                  "t": "forte",
                  "v": "Filtros Avançados"
                },
                {
                  "t": "texto",
                  "v": " fica ativo quando há), e se ele está na carteira de outro operador — nesse caso ele não aparece para você."
                }
              ]
            }
          ]
        },
        {
          "t": "subtitulo",
          "texto": "Filtrar com precisão"
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "forte",
              "v": "Filtros Avançados"
            },
            {
              "t": "texto",
              "v": " abre uma janela com status, país, etiqueta, produto, cidade, estado, período de inadimplência, faixa de valor e blacklist. Os resultados mudam a cada ajuste — "
            },
            {
              "t": "forte",
              "v": "Ver Resultados"
            },
            {
              "t": "texto",
              "v": " só fecha a janela."
            }
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-08.jpg",
          "alt": "Janela de filtros avançados de inadimplentes preenchida",
          "numero": "06",
          "legenda": [
            {
              "t": "forte",
              "v": "Filtros avançados."
            },
            {
              "t": "texto",
              "v": " "
            },
            {
              "t": "forte",
              "v": "Produto"
            },
            {
              "t": "texto",
              "v": " casa por trecho: digite \"trader\" e vem tudo que contém isso."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "subtitulo",
          "texto": "O perfil do aluno"
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "texto",
              "v": "É a tela onde você trabalha. Três números no topo, e é o do meio que importa na conversa:"
            }
          ]
        },
        {
          "t": "tabela",
          "matriz": false,
          "cabecalho": [
            [
              {
                "t": "texto",
                "v": "Cartão"
              }
            ],
            [
              {
                "t": "texto",
                "v": "O que é"
              }
            ],
            [
              {
                "t": "texto",
                "v": "Quando usar"
              }
            ]
          ],
          "linhas": [
            [
              [
                {
                  "t": "forte",
                  "v": "Valor Original dos Títulos"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "O que ele contratou."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Contexto histórico."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Dívida Atual"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "O que ele deve "
                },
                {
                  "t": "forte",
                  "v": "hoje"
                },
                {
                  "t": "texto",
                  "v": ", com multa e juros."
                }
              ],
              [
                {
                  "t": "forte",
                  "v": "É o número que você fala ao aluno."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Negociação Disponível"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Menor valor já negociado com ele antes."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Referência para a proposta."
                }
              ]
            ]
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-10.jpg",
          "alt": "Perfil do inadimplente com os três cartões de valores e os dados pessoais",
          "numero": "07",
          "legenda": [
            {
              "t": "forte",
              "v": "Perfil do aluno."
            },
            {
              "t": "texto",
              "v": " Antes de ligar, abra "
            },
            {
              "t": "forte",
              "v": "Notas"
            },
            {
              "t": "texto",
              "v": ": é onde a equipe registra o que já foi tentado."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "nota",
          "variante": "importante",
          "rotulo": "Trava de carteira",
          "corpo": [
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "Se "
                },
                {
                  "t": "forte",
                  "v": "Registrar Negociação"
                },
                {
                  "t": "texto",
                  "v": " estiver apagado com o aviso \"Em negociação por [nome]\", outro operador já está negociando com esse aluno. Fale com ele — não crie acordo paralelo. A trava solta quando aquela negociação for concluída ou encerrada."
                }
              ]
            }
          ]
        },
        {
          "t": "subtitulo",
          "texto": "Aluno na blacklist"
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "forte",
              "v": "Blacklist"
            },
            {
              "t": "texto",
              "v": " é a marca que diz \"a empresa decidiu parar de cobrar esta pessoa\" — falecimento, ação judicial, aluno representado por advogado, pedido formal de não-contato. Não é castigo por dívida antiga nem por aluno difícil."
            }
          ]
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "texto",
              "v": "Um aluno marcado aparece com a etiqueta "
            },
            {
              "t": "etiqueta",
              "v": "Blacklist",
              "cor": "vermelha"
            },
            {
              "t": "texto",
              "v": " na lista e, no perfil, com uma faixa vermelha no topo trazendo o "
            },
            {
              "t": "forte",
              "v": "motivo"
            },
            {
              "t": "texto",
              "v": ", quem marcou e quando. O motivo está sempre na tela, à vista — é o que você precisa saber para explicar a situação a quem perguntar."
            }
          ]
        },
        {
          "t": "nota",
          "variante": "importante",
          "rotulo": "O que fica bloqueado",
          "corpo": [
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "Enquanto a marca estiver ativa, o sistema "
                },
                {
                  "t": "forte",
                  "v": "recusa"
                },
                {
                  "t": "texto",
                  "v": ":"
                }
              ]
            },
            {
              "t": "lista",
              "ordenada": false,
              "itens": [
                [
                  {
                    "t": "texto",
                    "v": "registrar negociação nova;"
                  }
                ],
                [
                  {
                    "t": "texto",
                    "v": "emitir cobrança, em qualquer forma de pagamento;"
                  }
                ],
                [
                  {
                    "t": "texto",
                    "v": "gerar link de pagamento;"
                  }
                ],
                [
                  {
                    "t": "texto",
                    "v": "cobrar as parcelas automáticas de cartão recorrente, que ficam suspensas."
                  }
                ]
              ]
            },
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "O que já existe "
                },
                {
                  "t": "forte",
                  "v": "não"
                },
                {
                  "t": "texto",
                  "v": " é cancelado: negociações e cobranças anteriores continuam lá, e o aluno ainda consegue pagar um link que já recebeu. A blacklist impede "
                },
                {
                  "t": "forte",
                  "v": "nós"
                },
                {
                  "t": "texto",
                  "v": " cobrarmos, não ele pagar."
                }
              ]
            }
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-51.jpg",
          "alt": "Perfil de aluno na blacklist, com o selo no cabeçalho e a faixa vermelha do motivo",
          "numero": "08",
          "legenda": [
            {
              "t": "forte",
              "v": "Aluno na blacklist."
            },
            {
              "t": "texto",
              "v": " O selo fica no cabeçalho e a faixa traz o motivo; "
            },
            {
              "t": "forte",
              "v": "Registrar Negociação"
            },
            {
              "t": "texto",
              "v": " aparece bloqueado."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "nota",
          "variante": "dica",
          "rotulo": "Quem marca",
          "corpo": [
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "Só "
                },
                {
                  "t": "forte",
                  "v": "Gestor"
                },
                {
                  "t": "texto",
                  "v": ", "
                },
                {
                  "t": "forte",
                  "v": "Administrador"
                },
                {
                  "t": "texto",
                  "v": " e "
                },
                {
                  "t": "forte",
                  "v": "Dev"
                },
                {
                  "t": "texto",
                  "v": ", pelo botão "
                },
                {
                  "t": "forte",
                  "v": "Blacklist"
                },
                {
                  "t": "texto",
                  "v": " no perfil do aluno, e o motivo é obrigatório. O Operador vê a marca e o motivo, mas não marca nem desmarca — tirar um aluno da fila de cobrança é decisão de liderança."
                }
              ]
            },
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "Se você é Operador e precisa que um aluno entre ou saia da blacklist, fale com a liderança dizendo o motivo. Para desmarcar, o mesmo botão vira "
                },
                {
                  "t": "forte",
                  "v": "Remover da Blacklist"
                },
                {
                  "t": "texto",
                  "v": "; as parcelas de cartão recorrente que ficaram pendentes voltam a ser cobradas na execução seguinte."
                }
              ]
            }
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-52.jpg",
          "alt": "Modal Adicionar à Blacklist com o aviso do que passa a ser recusado e o campo de motivo",
          "numero": "09",
          "legenda": [
            {
              "t": "forte",
              "v": "Marcar na blacklist."
            },
            {
              "t": "texto",
              "v": " O modal lista o que o sistema passa a recusar, e o "
            },
            {
              "t": "forte",
              "v": "motivo"
            },
            {
              "t": "texto",
              "v": " é obrigatório — fica registrado com seu nome e a data."
            }
          ],
          "largura": 1024,
          "altura": 1244
        },
        {
          "t": "nota",
          "variante": "dica",
          "rotulo": "Achar ou esconder quem está na blacklist",
          "corpo": [
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "Em "
                },
                {
                  "t": "forte",
                  "v": "Filtros Avançados"
                },
                {
                  "t": "texto",
                  "v": ", o campo "
                },
                {
                  "t": "forte",
                  "v": "Blacklist"
                },
                {
                  "t": "texto",
                  "v": " tem três estados: mostrar todos (o padrão), "
                },
                {
                  "t": "forte",
                  "v": "ocultar"
                },
                {
                  "t": "texto",
                  "v": " quem está marcado — útil para trabalhar a fila do dia sem eles — ou listar "
                },
                {
                  "t": "forte",
                  "v": "somente"
                },
                {
                  "t": "texto",
                  "v": " os marcados, para revisar as marcas de tempo em tempo."
                }
              ]
            }
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-53.jpg",
          "alt": "Filtros Avançados com o campo Blacklist aberto mostrando as três opções",
          "numero": "10",
          "legenda": [
            {
              "t": "forte",
              "v": "Filtro de blacklist."
            },
            {
              "t": "texto",
              "v": " Os três estados: mostrar todos (o padrão), "
            },
            {
              "t": "forte",
              "v": "ocultar"
            },
            {
              "t": "texto",
              "v": " quem está marcado, ou listar "
            },
            {
              "t": "forte",
              "v": "somente"
            },
            {
              "t": "texto",
              "v": " os marcados."
            }
          ],
          "largura": 1600,
          "altura": 561
        },
        {
          "t": "subtitulo",
          "texto": "Entender de onde vem a dívida"
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "texto",
              "v": "Abra "
            },
            {
              "t": "forte",
              "v": "Histórico de Parcelas"
            },
            {
              "t": "texto",
              "v": ". As quatro linhas do fim separam o que já foi pago, o que está a vencer, o que está vencido, e o total em aberto."
            }
          ]
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "texto",
              "v": "No bloco "
            },
            {
              "t": "forte",
              "v": "Resumo de Títulos"
            },
            {
              "t": "texto",
              "v": ", acima, o campo "
            },
            {
              "t": "forte",
              "v": "Data Última Cobrança"
            },
            {
              "t": "texto",
              "v": " diz quando foi a última vez que uma cobrança foi emitida para este aluno — em qualquer forma de pagamento, inclusive uma que depois foi cancelada. Serve para não cobrar duas vezes na mesma semana e para achar quem está esquecido há meses. Se aparecer "
            },
            {
              "t": "forte",
              "v": "Nunca cobrado"
            },
            {
              "t": "texto",
              "v": ", ninguém emitiu cobrança para ele ainda. Não é registro de contato: ligação e mensagem ficam nas "
            },
            {
              "t": "forte",
              "v": "Notas"
            },
            {
              "t": "texto",
              "v": "."
            }
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-54.jpg",
          "alt": "Resumo de Títulos do perfil, com o campo Data Última Cobrança preenchido",
          "numero": "11",
          "legenda": [
            {
              "t": "forte",
              "v": "Data Última Cobrança."
            },
            {
              "t": "texto",
              "v": " Quando saiu a cobrança mais recente para o aluno — em qualquer forma de pagamento, inclusive uma que depois foi cancelada. Sem nenhuma emitida, aparece "
            },
            {
              "t": "forte",
              "v": "Nunca cobrado"
            },
            {
              "t": "texto",
              "v": "."
            }
          ],
          "largura": 1600,
          "altura": 235
        },
        {
          "t": "figura",
          "arquivo": "fig-13.jpg",
          "alt": "Histórico de parcelas expandido com as linhas de totais",
          "numero": "12",
          "legenda": [
            {
              "t": "forte",
              "v": "Histórico de parcelas."
            },
            {
              "t": "texto",
              "v": " "
            },
            {
              "t": "etiqueta",
              "v": "Atrasado",
              "cor": "vermelha"
            },
            {
              "t": "texto",
              "v": " é o que já venceu; "
            },
            {
              "t": "etiqueta",
              "v": "Pendente",
              "cor": "laranja"
            },
            {
              "t": "texto",
              "v": " ainda vai vencer."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "subtitulo",
          "texto": "Endereços"
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "texto",
              "v": "Um aluno pode ter vários — residencial, cobrança, comercial — e exatamente um marcado como "
            },
            {
              "t": "forte",
              "v": "Principal"
            },
            {
              "t": "texto",
              "v": ", que é o que aparece na lista e nas exportações. Nenhum campo é obrigatório: endereço de cobrança chega incompleto com frequência."
            }
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-11.jpg",
          "alt": "Bloco de endereços do aluno com o endereço principal destacado",
          "numero": "13",
          "legenda": [
            {
              "t": "forte",
              "v": "Endereços."
            },
            {
              "t": "texto",
              "v": " A estrela promove a principal; o primeiro cadastrado já vira principal sozinho."
            }
          ],
          "largura": 1600,
          "altura": 190
        },
        {
          "t": "subtitulo",
          "texto": "Cadastrar um inadimplente"
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "forte",
              "v": "Novo Inadimplente"
            },
            {
              "t": "texto",
              "v": ", na lista. Três blocos: dados pessoais, dados da inadimplência e endereço. O bloco do meio é o que faz o aluno virar inadimplente de fato — ele cria a primeira dívida, com uma parcela vencida na data informada."
            }
          ]
        },
        {
          "t": "tabela",
          "matriz": false,
          "cabecalho": [
            [
              {
                "t": "texto",
                "v": "Campo"
              }
            ],
            [
              {
                "t": "texto",
                "v": "Obrigatório"
              }
            ],
            [
              {
                "t": "texto",
                "v": "Regra"
              }
            ]
          ],
          "linhas": [
            [
              [
                {
                  "t": "forte",
                  "v": "Nome Completo"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Sim"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Só letras, espaço, hífen e apóstrofo."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Email"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Sim"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "—"
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "CPF/CNPJ"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Não"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Só números; a máscara aparece sozinha. Não muda depois."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Produto"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Sim"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "O que ele comprou. É por aqui que o filtro de produto funciona."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Data de Início da Inadimplência"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Sim"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Não aceita data futura."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Valor em Aberto"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Sim"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Vá digitando: os centavos se formam da direita. Máximo R$ 100.000,00."
                }
              ]
            ]
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-09.jpg",
          "alt": "Janela Criar Inadimplente com os três blocos de campos",
          "numero": "14",
          "legenda": [
            {
              "t": "forte",
              "v": "Criar inadimplente."
            },
            {
              "t": "texto",
              "v": " Preencha o "
            },
            {
              "t": "forte",
              "v": "País"
            },
            {
              "t": "texto",
              "v": " e depois o "
            },
            {
              "t": "forte",
              "v": "CEP"
            },
            {
              "t": "texto",
              "v": ": para o Brasil, o endereço vem sozinho."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "subtitulo",
          "texto": "Muitos alunos de uma vez"
        },
        {
          "t": "passos",
          "itens": [
            [
              {
                "t": "forte",
                "v": "Importar"
              },
              {
                "t": "texto",
                "v": ", na lista de inadimplentes."
              }
            ],
            [
              {
                "t": "forte",
                "v": "Baixar modelo"
              },
              {
                "t": "texto",
                "v": " — use essa planilha, ela já tem os nomes de coluna certos."
              }
            ],
            [
              {
                "t": "texto",
                "v": "Uma linha por aluno. "
              },
              {
                "t": "forte",
                "v": "Nome"
              },
              {
                "t": "texto",
                "v": " e "
              },
              {
                "t": "forte",
                "v": "CPF/CNPJ"
              },
              {
                "t": "texto",
                "v": " são obrigatórios; preencha também os dados da dívida e ela é criada junto."
              }
            ],
            [
              {
                "t": "texto",
                "v": "Arraste o arquivo e clique em "
              },
              {
                "t": "forte",
                "v": "Importar"
              },
              {
                "t": "texto",
                "v": "."
              }
            ]
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-49.jpg",
          "alt": "Resultado da importação com os contadores de criados, ignorados e erros",
          "numero": "15",
          "legenda": [
            {
              "t": "forte",
              "v": "Resultado."
            },
            {
              "t": "texto",
              "v": " "
            },
            {
              "t": "forte",
              "v": "Ignorados"
            },
            {
              "t": "texto",
              "v": " não é erro — é CPF que já existia. Corrija só as linhas com erro e reenvie apenas elas."
            }
          ],
          "largura": 1024,
          "altura": 936
        },
        {
          "t": "nota",
          "variante": "importante",
          "rotulo": "Atenção ao CPF na planilha",
          "corpo": [
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "A importação exige "
                },
                {
                  "t": "forte",
                  "v": "CPF matematicamente válido"
                },
                {
                  "t": "texto",
                  "v": " (com dígitos verificadores corretos), enquanto o cadastro manual aceita qualquer sequência de 11 dígitos. Um CPF que o formulário aceita pode ser recusado na planilha — confira a origem dos dados antes de importar em volume."
                }
              ]
            }
          ]
        }
      ]
    },
    {
      "id": "s5",
      "numero": "05",
      "titulo": "Negociar",
      "blocos": [
        {
          "t": "acesso",
          "rotulo": "Quem acessa",
          "perfis": [
            {
              "nome": "Operador",
              "tem": true
            },
            {
              "nome": "Gestor",
              "tem": true
            },
            {
              "nome": "Administrador",
              "tem": true
            },
            {
              "nome": "Dev",
              "tem": true
            }
          ]
        },
        {
          "t": "resumo",
          "texto": [
            {
              "t": "texto",
              "v": "A negociação cobre "
            },
            {
              "t": "forte",
              "v": "exatamente as parcelas que você marcar"
            },
            {
              "t": "texto",
              "v": " — não a dívida inteira do aluno. É comum negociar só o vencido e deixar o resto no calendário original."
            }
          ]
        },
        {
          "t": "nota",
          "variante": "dica",
          "rotulo": "Botão apagado",
          "corpo": [
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "Se "
                },
                {
                  "t": "forte",
                  "v": "Registrar Negociação"
                },
                {
                  "t": "texto",
                  "v": " estiver apagado, veja o aviso abaixo dele: pode ser a trava de carteira (outro operador negocia com esse aluno) ou a "
                },
                {
                  "t": "etiqueta",
                  "v": "Blacklist",
                  "cor": "vermelha"
                },
                {
                  "t": "texto",
                  "v": " — nesse caso a cobrança dele está suspensa por decisão da empresa, e o motivo está na faixa vermelha do topo do perfil."
                }
              ]
            }
          ]
        },
        {
          "t": "subtitulo",
          "texto": "Montar a proposta"
        },
        {
          "t": "passos",
          "itens": [
            [
              {
                "t": "texto",
                "v": "No perfil do aluno, "
              },
              {
                "t": "forte",
                "v": "Registrar Negociação"
              },
              {
                "t": "texto",
                "v": "."
              }
            ],
            [
              {
                "t": "texto",
                "v": "Em "
              },
              {
                "t": "forte",
                "v": "Parcelas a Negociar"
              },
              {
                "t": "texto",
                "v": ", marque as que entram no acordo. O resumo abaixo soma só as marcadas."
              }
            ],
            [
              {
                "t": "texto",
                "v": "Se houver campanha vigente que se aplique, escolha em "
              },
              {
                "t": "forte",
                "v": "Campanha com condição especial"
              },
              {
                "t": "texto",
                "v": " — o teto de desconto dela passa a valer."
              }
            ],
            [
              {
                "t": "forte",
                "v": "Adicionar Forma de Pagamento"
              },
              {
                "t": "texto",
                "v": " e escolha como o aluno vai pagar. Pode adicionar mais de uma para apresentar opções."
              }
            ],
            [
              {
                "t": "texto",
                "v": "Na linha criada, preencha "
              },
              {
                "t": "forte",
                "v": "Valor Total"
              },
              {
                "t": "texto",
                "v": ", "
              },
              {
                "t": "forte",
                "v": "Parcelas"
              },
              {
                "t": "texto",
                "v": " e "
              },
              {
                "t": "forte",
                "v": "Primeira Parcela"
              },
              {
                "t": "texto",
                "v": ". Para dar desconto, digite o percentual e clique na calculadora ao lado."
              }
            ]
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-18.jpg",
          "alt": "Bloco Parcelas a Negociar com parcelas marcadas e o resumo da dívida",
          "numero": "16",
          "legenda": [
            {
              "t": "forte",
              "v": "Escolher as parcelas."
            },
            {
              "t": "texto",
              "v": " O "
            },
            {
              "t": "forte",
              "v": "Valor Total da Dívida"
            },
            {
              "t": "texto",
              "v": " no resumo reflete só o que está marcado."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "figura",
          "arquivo": "fig-19.jpg",
          "alt": "Bloco Formas de Pagamento com uma linha preenchida",
          "numero": "17",
          "legenda": [
            {
              "t": "forte",
              "v": "Formas de pagamento."
            },
            {
              "t": "texto",
              "v": " A coluna "
            },
            {
              "t": "forte",
              "v": "Gateway"
            },
            {
              "t": "texto",
              "v": " é só leitura — quem processa vem do cadastro da forma. Formas manuais mostram \"Manual — confirmação via comprovante\"."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "nota",
          "variante": "dica",
          "rotulo": "Antes de fechar",
          "corpo": [
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "forte",
                  "v": "Copiar Resumo"
                },
                {
                  "t": "texto",
                  "v": " monta a mensagem pronta para o aluno — saudação conforme a hora, valor em aberto, as condições oferecidas e validade de 30 dias. Cole no WhatsApp e mande."
                }
              ]
            }
          ]
        },
        {
          "t": "subtitulo",
          "texto": "Salvar e o que trava"
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "texto",
              "v": "A ordem é sempre: "
            },
            {
              "t": "forte",
              "v": "Salvar como Rascunho"
            },
            {
              "t": "texto",
              "v": " primeiro, "
            },
            {
              "t": "forte",
              "v": "Gerar Links de Pagamento"
            },
            {
              "t": "texto",
              "v": " depois. A frase abaixo dos botões diz sempre qual é o próximo passo possível — se ela manda marcar parcela, é porque nada foi marcado ainda."
            }
          ]
        },
        {
          "t": "tabela",
          "matriz": false,
          "cabecalho": [
            [
              {
                "t": "texto",
                "v": "A tela diz"
              }
            ],
            [
              {
                "t": "texto",
                "v": "Significa"
              }
            ]
          ],
          "linhas": [
            [
              [
                {
                  "t": "texto",
                  "v": "\"Este aluno não tem parcela em aberto…\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Não há o que negociar. Cadastre a dívida no perfil, em "
                },
                {
                  "t": "forte",
                  "v": "Nova Dívida"
                },
                {
                  "t": "texto",
                  "v": "."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"Marque em Parcelas a Negociar…\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Nenhuma parcela marcada."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"Adicione ao menos uma forma de pagamento…\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Falta dizer como o aluno vai pagar."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"Salve o rascunho para habilitar…\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Está tudo pronto; falta registrar."
                }
              ]
            ]
          ]
        },
        {
          "t": "nota",
          "variante": "importante",
          "rotulo": "Desconto acima do limite",
          "corpo": [
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "Passando do limite configurado (padrão "
                },
                {
                  "t": "forte",
                  "v": "15%"
                },
                {
                  "t": "texto",
                  "v": "), aparece o aviso laranja, a liderança de Cobrança recebe uma notificação, e "
                },
                {
                  "t": "forte",
                  "v": "a geração das cobranças fica bloqueada até a aprovação"
                },
                {
                  "t": "texto",
                  "v": ". Não é erro seu — é o fluxo. Avise a liderança e aguarde."
                }
              ]
            }
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-44.jpg",
          "alt": "Aviso de desconto acima do limite exigindo aprovação",
          "numero": "18",
          "legenda": [
            {
              "t": "forte",
              "v": "Desconto que precisa de aprovação."
            },
            {
              "t": "texto",
              "v": " O aviso aparece na própria linha, antes de você salvar."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "nota",
          "variante": "dica",
          "rotulo": "Proposta acima da dívida",
          "corpo": [
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "É permitida — é o caso de parcelamento com juros — e o sistema aceita até "
                },
                {
                  "t": "forte",
                  "v": "110% da dívida"
                },
                {
                  "t": "texto",
                  "v": ". Nesse caso o resumo mostra "
                },
                {
                  "t": "forte",
                  "v": "Acréscimo Aplicado"
                },
                {
                  "t": "texto",
                  "v": " em laranja, no lugar do desconto, e diz o valor máximo em reais."
                }
              ]
            }
          ]
        },
        {
          "t": "subtitulo",
          "texto": "Aprovar ou recusar um desconto"
        },
        {
          "t": "acesso",
          "rotulo": "Quem faz",
          "perfis": [
            {
              "nome": "Operador",
              "tem": false
            },
            {
              "nome": "Gestor",
              "tem": true
            },
            {
              "nome": "Administrador",
              "tem": true
            },
            {
              "nome": "Dev",
              "tem": true
            }
          ]
        },
        {
          "t": "passos",
          "itens": [
            [
              {
                "t": "texto",
                "v": "Em "
              },
              {
                "t": "forte",
                "v": "Gestão de Negociações"
              },
              {
                "t": "texto",
                "v": ", clique em "
              },
              {
                "t": "forte",
                "v": "Aguardando Aprovação de Desconto"
              },
              {
                "t": "texto",
                "v": "."
              }
            ],
            [
              {
                "t": "texto",
                "v": "Na linha, use o visto para aprovar ou o \"x\" para recusar."
              }
            ]
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-20.jpg",
          "alt": "Lista filtrada nas negociações aguardando aprovação de desconto",
          "numero": "19",
          "legenda": [
            {
              "t": "forte",
              "v": "Fila de aprovação."
            },
            {
              "t": "texto",
              "v": " A etiqueta "
            },
            {
              "t": "etiqueta",
              "v": "Desconto pendente",
              "cor": "laranja"
            },
            {
              "t": "texto",
              "v": " marca quem está travado esperando decisão."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "subtitulo",
          "texto": "Acompanhar as negociações"
        },
        {
          "t": "figura",
          "arquivo": "fig-16.jpg",
          "alt": "Lista de negociações com status, valores, progresso e ações",
          "numero": "20",
          "legenda": [
            {
              "t": "forte",
              "v": "Gestão de Negociações."
            },
            {
              "t": "texto",
              "v": " "
            },
            {
              "t": "forte",
              "v": "Valor − Recuperado = Restante"
            },
            {
              "t": "texto",
              "v": ", e o progresso é a fração paga. Se a linha não fecha, algo está errado."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "tabela",
          "matriz": false,
          "cabecalho": [
            [
              {
                "t": "texto",
                "v": "Etiqueta"
              }
            ],
            [
              {
                "t": "texto",
                "v": "Onde está a negociação"
              }
            ]
          ],
          "linhas": [
            [
              [
                {
                  "t": "etiqueta",
                  "v": "Pendente",
                  "cor": "laranja"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Registrada, ainda sem acordo aceito."
                }
              ]
            ],
            [
              [
                {
                  "t": "etiqueta",
                  "v": "Em Andamento",
                  "cor": "azul"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Aluno começou a pagar."
                }
              ]
            ],
            [
              [
                {
                  "t": "etiqueta",
                  "v": "Acordado",
                  "cor": "roxa"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Aceitou a proposta; pagamento em curso."
                }
              ]
            ],
            [
              [
                {
                  "t": "etiqueta",
                  "v": "Concluído",
                  "cor": "verde"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Pago por inteiro."
                }
              ]
            ],
            [
              [
                {
                  "t": "etiqueta",
                  "v": "Cancelado",
                  "cor": "vermelha"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Encerrada — as parcelas voltaram a ficar livres."
                }
              ]
            ]
          ]
        },
        {
          "t": "subtitulo",
          "texto": "Encerrar, descartar, arquivar"
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "texto",
              "v": "São três coisas diferentes, e trocar uma pela outra bagunça o histórico:"
            }
          ]
        },
        {
          "t": "tabela",
          "matriz": false,
          "cabecalho": [
            [
              {
                "t": "texto",
                "v": "Ação"
              }
            ],
            [
              {
                "t": "texto",
                "v": "O que faz"
              }
            ],
            [
              {
                "t": "texto",
                "v": "Quando usar"
              }
            ]
          ],
          "linhas": [
            [
              [
                {
                  "t": "forte",
                  "v": "Encerrar negociação"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Cancela o acordo, "
                },
                {
                  "t": "forte",
                  "v": "devolve as parcelas"
                },
                {
                  "t": "texto",
                  "v": " para nova negociação e registra o motivo. A liderança é avisada."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "O acordo não vai se concretizar."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Descartar negociação"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Tira da lista, de forma reversível. Não devolve parcela nem registra motivo."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Foi criada por engano."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Arquivar"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Esconde da lista uma negociação "
                },
                {
                  "t": "forte",
                  "v": "já encerrada ou concluída"
                },
                {
                  "t": "texto",
                  "v": "."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Organização, depois do fim."
                }
              ]
            ]
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-23.jpg",
          "alt": "Janela Encerrar Negociação com o campo de motivo preenchido",
          "numero": "21",
          "legenda": [
            {
              "t": "forte",
              "v": "Encerrar."
            },
            {
              "t": "texto",
              "v": " O motivo fica nas observações e acompanha o aviso à liderança. Só aparece em negociação que ainda não terminou."
            }
          ],
          "largura": 1600,
          "altura": 900
        }
      ]
    },
    {
      "id": "s6",
      "numero": "06",
      "titulo": "Cobrar",
      "blocos": [
        {
          "t": "acesso",
          "rotulo": "Quem emite",
          "perfis": [
            {
              "nome": "Operador",
              "tem": true
            },
            {
              "nome": "Gestor",
              "tem": true
            },
            {
              "nome": "Administrador",
              "tem": true
            },
            {
              "nome": "Dev",
              "tem": true
            }
          ]
        },
        {
          "t": "resumo",
          "texto": [
            {
              "t": "texto",
              "v": "Da negociação salva nascem as cobranças — "
            },
            {
              "t": "forte",
              "v": "uma por forma de pagamento"
            },
            {
              "t": "texto",
              "v": ". Cada uma tem seu próprio link."
            }
          ]
        },
        {
          "t": "nota",
          "variante": "dica",
          "rotulo": "Aluno na blacklist",
          "corpo": [
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "As cobranças que já existem continuam nesta tela e podem ser pagas, mas emitir cobrança nova ou gerar link é recusado — inclusive para negociação criada antes da marca. A tela avisa antes de você tentar."
                }
              ]
            }
          ]
        },
        {
          "t": "subtitulo",
          "texto": "Como chegar na tela de cobranças"
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "texto",
              "v": "Três caminhos levam ao mesmo lugar:"
            }
          ]
        },
        {
          "t": "caminhos",
          "itens": [
            {
              "de": "Criando",
              "texto": [
                {
                  "t": "texto",
                  "v": "O botão "
                },
                {
                  "t": "forte",
                  "v": "Gerar Links de Pagamento"
                },
                {
                  "t": "texto",
                  "v": ", na tela de negociação, leva direto para lá depois de emitir."
                }
              ]
            },
            {
              "de": "Pela lista",
              "texto": [
                {
                  "t": "texto",
                  "v": "Em "
                },
                {
                  "t": "forte",
                  "v": "Gestão de Negociações"
                },
                {
                  "t": "texto",
                  "v": ", o ícone de corrente ("
                },
                {
                  "t": "forte",
                  "v": "Ver Links"
                },
                {
                  "t": "texto",
                  "v": ") na coluna Ações."
                }
              ]
            },
            {
              "de": "Pelo perfil",
              "texto": [
                {
                  "t": "texto",
                  "v": "No perfil do aluno, bloco "
                },
                {
                  "t": "forte",
                  "v": "Negociações"
                },
                {
                  "t": "texto",
                  "v": ", o botão "
                },
                {
                  "t": "forte",
                  "v": "Links"
                },
                {
                  "t": "texto",
                  "v": " na linha da negociação."
                }
              ]
            }
          ]
        },
        {
          "t": "nota",
          "variante": "dica",
          "rotulo": "O título muda",
          "corpo": [
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "Entrando por uma negociação, a tela se chama "
                },
                {
                  "t": "forte",
                  "v": "Gestão de Cobranças da Negociação"
                },
                {
                  "t": "texto",
                  "v": ". Clicando em "
                },
                {
                  "t": "forte",
                  "v": "Ver todas as negociações do cliente"
                },
                {
                  "t": "texto",
                  "v": ", vira "
                },
                {
                  "t": "forte",
                  "v": "Geração e Gerenciamento de Links de Pagamento"
                },
                {
                  "t": "texto",
                  "v": ". É a mesma tela, com escopo diferente."
                }
              ]
            }
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-24.jpg",
          "alt": "Tela de gestão de cobranças da negociação com cobranças de vários métodos",
          "numero": "22",
          "legenda": [
            {
              "t": "forte",
              "v": "As cobranças."
            },
            {
              "t": "texto",
              "v": " Uma linha por forma de pagamento, cada uma com o próprio estado e o próprio link."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "subtitulo",
          "texto": "O que mandar para o aluno, por método"
        },
        {
          "t": "tabela",
          "matriz": false,
          "cabecalho": [
            [
              {
                "t": "texto",
                "v": "Método"
              }
            ],
            [
              {
                "t": "texto",
                "v": "O que copiar"
              }
            ]
          ],
          "linhas": [
            [
              [
                {
                  "t": "forte",
                  "v": "PIX"
                }
              ],
              [
                {
                  "t": "forte",
                  "v": "Copiar código Pix"
                },
                {
                  "t": "texto",
                  "v": ". O QR Code também está na linha, se preferir mandar a imagem."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Boleto"
                }
              ],
              [
                {
                  "t": "forte",
                  "v": "Copiar linha digitável"
                },
                {
                  "t": "texto",
                  "v": ", ou "
                },
                {
                  "t": "forte",
                  "v": "Abrir boleto"
                },
                {
                  "t": "texto",
                  "v": " para baixar o arquivo."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Cartão"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "O ícone de compartilhar: "
                },
                {
                  "t": "forte",
                  "v": "Copiar link de pagamento desta cobrança"
                },
                {
                  "t": "texto",
                  "v": "."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Manual"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Nada — não há link. Combine o pagamento por fora e depois anexe o comprovante."
                }
              ]
            ]
          ]
        },
        {
          "t": "nota",
          "variante": "importante",
          "rotulo": "Cuidado ao mandar mais de um",
          "corpo": [
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "É "
                },
                {
                  "t": "forte",
                  "v": "um link por forma de pagamento"
                },
                {
                  "t": "texto",
                  "v": ", não um link que cobre tudo. Se você ofereceu PIX e boleto e mandou os dois, o aluno pode pagar os dois. Mande só o da forma que ele escolheu e "
                },
                {
                  "t": "forte",
                  "v": "cancele as outras cobranças"
                },
                {
                  "t": "texto",
                  "v": "."
                }
              ]
            }
          ]
        },
        {
          "t": "subtitulo",
          "texto": "Acompanhar"
        },
        {
          "t": "lista",
          "ordenada": false,
          "itens": [
            [
              {
                "t": "forte",
                "v": "Atualizar status"
              },
              {
                "t": "texto",
                "v": " — consulta a situação real em quem processa o pagamento. Use de tempo em tempo; quando entra, a linha muda para "
              },
              {
                "t": "etiqueta",
                "v": "Pago",
                "cor": "verde"
              },
              {
                "t": "texto",
                "v": " sozinha."
              }
            ],
            [
              {
                "t": "forte",
                "v": "Cancelar cobrança"
              },
              {
                "t": "texto",
                "v": " — indisponível se já foi paga, cancelada ou estornada. Exclusivo de Administrador e Dev."
              }
            ]
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-25.jpg",
          "alt": "Linha de cobrança manual com o texto aguardando comprovante",
          "numero": "23",
          "legenda": [
            {
              "t": "forte",
              "v": "Cobrança manual."
            },
            {
              "t": "texto",
              "v": " Sem link: \"Aguardando comprovante\". Ela só é confirmada depois que alguém validar o comprovante."
            }
          ],
          "largura": 1600,
          "altura": 900
        }
      ]
    },
    {
      "id": "s7",
      "numero": "07",
      "titulo": "Confirmar o pagamento",
      "blocos": [
        {
          "t": "resumo",
          "texto": [
            {
              "t": "texto",
              "v": "Quando o aluno paga por fora — transferência, PIX na conta, cartão na maquininha — a baixa tem três passos, cada um de uma pessoa diferente. Nenhum pode ser pulado."
            }
          ]
        },
        {
          "t": "tabela",
          "matriz": false,
          "cabecalho": [
            [
              {
                "t": "texto",
                "v": "Passo"
              }
            ],
            [
              {
                "t": "texto",
                "v": "Quem faz"
              }
            ],
            [
              {
                "t": "texto",
                "v": "O que faz"
              }
            ]
          ],
          "linhas": [
            [
              [
                {
                  "t": "forte",
                  "v": "1. Anexar"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Operador"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Sobe o comprovante na negociação."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "2. Validar"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Gestor · Admin"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Confere e clica em "
                },
                {
                  "t": "forte",
                  "v": "Validar"
                },
                {
                  "t": "texto",
                  "v": "."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "3. Dar baixa"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Gestor · Admin · Dev"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Confirma o recebimento na cobrança."
                }
              ]
            ]
          ]
        },
        {
          "t": "subtitulo",
          "texto": "Passo 1 — anexar"
        },
        {
          "t": "passos",
          "itens": [
            [
              {
                "t": "texto",
                "v": "No perfil do aluno, expanda a negociação e clique em "
              },
              {
                "t": "forte",
                "v": "Upload de Comprovante"
              },
              {
                "t": "texto",
                "v": "."
              }
            ],
            [
              {
                "t": "texto",
                "v": "Arraste o arquivo, clique para escolher, ou cole com "
              },
              {
                "t": "forte",
                "v": "Ctrl+V"
              },
              {
                "t": "texto",
                "v": " — útil para print. Aceita JPG, PNG, PDF e DOCX até 7,5 MB."
              }
            ],
            [
              {
                "t": "forte",
                "v": "Revisar e Enviar"
              },
              {
                "t": "texto",
                "v": ", confira a pré-visualização, e "
              },
              {
                "t": "forte",
                "v": "Confirmar Envio"
              },
              {
                "t": "texto",
                "v": "."
              }
            ]
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-29.jpg",
          "alt": "Janela de comprovantes de uma negociação com arquivos em estados diferentes",
          "numero": "24",
          "legenda": [
            {
              "t": "forte",
              "v": "Comprovantes da negociação."
            },
            {
              "t": "texto",
              "v": " Os botões "
            },
            {
              "t": "forte",
              "v": "Validar"
            },
            {
              "t": "texto",
              "v": " e "
            },
            {
              "t": "forte",
              "v": "Rejeitar"
            },
            {
              "t": "texto",
              "v": " só aparecem para quem pode validar."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "subtitulo",
          "texto": "Passo 2 — validar"
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "texto",
              "v": "No menu, "
            },
            {
              "t": "forte",
              "v": "Comprovantes"
            },
            {
              "t": "texto",
              "v": ": a fila com todos do sistema. Abra o arquivo, confira se valor e data batem com a cobrança, e decida."
            }
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-30.jpg",
          "alt": "Fila de validação de comprovantes com os três estados",
          "numero": "25",
          "legenda": [
            {
              "t": "forte",
              "v": "Fila de validação."
            },
            {
              "t": "texto",
              "v": " O Operador não tem esta tela — ela lista a base toda, e ele é escopado à própria carteira."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "subtitulo",
          "texto": "Passo 3 — dar baixa"
        },
        {
          "t": "passos",
          "itens": [
            [
              {
                "t": "texto",
                "v": "Na tela de cobranças, ache a linha manual (\"Aguardando comprovante\")."
              }
            ],
            [
              {
                "t": "texto",
                "v": "Clique em "
              },
              {
                "t": "forte",
                "v": "Confirmar recebimento manual"
              },
              {
                "t": "texto",
                "v": "."
              }
            ],
            [
              {
                "t": "texto",
                "v": "Confirme o aviso. A cobrança passa a "
              },
              {
                "t": "etiqueta",
                "v": "Pago",
                "cor": "verde"
              },
              {
                "t": "texto",
                "v": "."
              }
            ]
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-48.jpg",
          "alt": "Linha de cobrança manual com o botão de confirmar recebimento em foco",
          "numero": "26",
          "legenda": [
            {
              "t": "forte",
              "v": "A baixa."
            },
            {
              "t": "texto",
              "v": " Recusada enquanto não houver comprovante "
            },
            {
              "t": "forte",
              "v": "validado"
            },
            {
              "t": "texto",
              "v": " — a regra existe para a baixa nunca depender só da palavra de quem clicou."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "nota",
          "variante": "importante",
          "rotulo": "Validar não dá baixa",
          "corpo": [
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "Validar o comprovante "
                },
                {
                  "t": "forte",
                  "v": "libera"
                },
                {
                  "t": "texto",
                  "v": " a baixa; não a executa. Depois de validar, alguém precisa confirmar o recebimento na cobrança. São dois cliques, em duas telas, possivelmente de duas pessoas."
                }
              ]
            }
          ]
        },
        {
          "t": "subtitulo",
          "texto": "Aprovar a negociação inteira"
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "texto",
              "v": "No bloco "
            },
            {
              "t": "forte",
              "v": "Negociações"
            },
            {
              "t": "texto",
              "v": " do perfil existe "
            },
            {
              "t": "forte",
              "v": "Aprovar Manualmente"
            },
            {
              "t": "texto",
              "v": ": marca a negociação como concluída e totalmente recuperada, e "
            },
            {
              "t": "forte",
              "v": "lança a comissão"
            },
            {
              "t": "texto",
              "v": ". Use apenas quando o acordo inteiro foi liquidado — não como atalho para uma cobrança."
            }
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-21.jpg",
          "alt": "Bloco de negociações no perfil do aluno, com uma negociação expandida",
          "numero": "27",
          "legenda": [
            {
              "t": "forte",
              "v": "Negociações no perfil."
            },
            {
              "t": "texto",
              "v": " Expandindo, aparecem as cobranças e as ações. O botão fica apagado até haver comprovante anexado."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "subtitulo",
          "texto": "Pagamentos do mês"
        },
        {
          "t": "figura",
          "arquivo": "fig-26.jpg",
          "alt": "Tela Pagamentos do Mês, vazia",
          "numero": "28",
          "legenda": [
            {
              "t": "forte",
              "v": "Pagamentos do Mês."
            },
            {
              "t": "texto",
              "v": " Esta tela lê o modelo antigo de link, que o fluxo atual não gera mais — por isso aparece vazia. Para ver cobrança de verdade, entre pela negociação."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "nota",
          "variante": "pendente",
          "rotulo": "Limitação conhecida",
          "corpo": [
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "A tela de "
                },
                {
                  "t": "forte",
                  "v": "Pagamentos"
                },
                {
                  "t": "texto",
                  "v": " não mostra as cobranças emitidas hoje. Enquanto isso não for ajustado, use "
                },
                {
                  "t": "forte",
                  "v": "Gestão de Negociações"
                },
                {
                  "t": "texto",
                  "v": " → "
                },
                {
                  "t": "forte",
                  "v": "Ver Links"
                },
                {
                  "t": "texto",
                  "v": " para acompanhar o que foi cobrado e o que foi pago."
                }
              ]
            }
          ]
        }
      ]
    },
    {
      "id": "s8",
      "numero": "08",
      "titulo": "Comissões",
      "blocos": [
        {
          "t": "resumo",
          "texto": [
            {
              "t": "texto",
              "v": "Comissão é apurada por "
            },
            {
              "t": "forte",
              "v": "mês fechado"
            },
            {
              "t": "texto",
              "v": ", sobre o valor recuperado. O Operador vê só as próprias, sob o título "
            },
            {
              "t": "forte",
              "v": "Minhas Comissões"
            },
            {
              "t": "texto",
              "v": "."
            }
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-31.jpg",
          "alt": "Tela de comissões com totais, regras por forma de pagamento e a tabela por usuário",
          "numero": "29",
          "legenda": [
            {
              "t": "forte",
              "v": "Comissões."
            },
            {
              "t": "texto",
              "v": " "
            },
            {
              "t": "forte",
              "v": "Taxa Efetiva"
            },
            {
              "t": "texto",
              "v": " é a média que resultou — não a taxa cadastrada."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "nota",
          "variante": "importante",
          "rotulo": "Qual taxa vale",
          "corpo": [
            {
              "t": "lista",
              "ordenada": true,
              "itens": [
                [
                  {
                    "t": "texto",
                    "v": "A "
                  },
                  {
                    "t": "forte",
                    "v": "taxa individual"
                  },
                  {
                    "t": "texto",
                    "v": " do usuário, se estiver preenchida em Usuários."
                  }
                ],
                [
                  {
                    "t": "texto",
                    "v": "A "
                  },
                  {
                    "t": "forte",
                    "v": "regra da forma de pagamento"
                  },
                  {
                    "t": "texto",
                    "v": " da dívida."
                  }
                ],
                [
                  {
                    "t": "texto",
                    "v": "O "
                  },
                  {
                    "t": "forte",
                    "v": "percentual padrão"
                  },
                  {
                    "t": "texto",
                    "v": " do sistema."
                  }
                ]
              ]
            },
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "Quando a negociação cobre dívidas com formas de pagamento diferentes, o sistema não escolhe entre elas: aplica o padrão. E comissão de negociação já fechada fica congelada — mudar a taxa hoje só afeta o que ainda não fechou."
                }
              ]
            }
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-32.jpg",
          "alt": "Janela Nova Regra de Comissão com o exemplo de cálculo",
          "numero": "30",
          "legenda": [
            {
              "t": "forte",
              "v": "Regra por forma de pagamento."
            },
            {
              "t": "texto",
              "v": " Ao editar, a forma fica travada: ela é a identidade da regra."
            }
          ],
          "largura": 1600,
          "altura": 900
        }
      ]
    },
    {
      "id": "s9",
      "numero": "09",
      "titulo": "Campanhas e formas de pagamento",
      "blocos": [
        {
          "t": "acesso",
          "rotulo": "Quem acessa",
          "perfis": [
            {
              "nome": "Operador",
              "tem": false
            },
            {
              "nome": "Gestor",
              "tem": true
            },
            {
              "nome": "Administrador",
              "tem": true
            },
            {
              "nome": "Dev",
              "tem": true
            }
          ]
        },
        {
          "t": "subtitulo",
          "texto": "Campanhas"
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "texto",
              "v": "Liberam um teto de desconto especial por período, sem mexer na configuração geral. O Operador não vê esta tela, mas usa as campanhas no seletor da negociação."
            }
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-33.jpg",
          "alt": "Lista de campanhas com os três estados possíveis",
          "numero": "31",
          "legenda": [
            {
              "t": "forte",
              "v": "Campanhas."
            },
            {
              "t": "texto",
              "v": " "
            },
            {
              "t": "etiqueta",
              "v": "Vigente",
              "cor": "verde"
            },
            {
              "t": "texto",
              "v": " está ativa e no período; "
            },
            {
              "t": "etiqueta",
              "v": "Fora do período",
              "cor": "azul"
            },
            {
              "t": "texto",
              "v": " está ativa mas fora das datas; "
            },
            {
              "t": "etiqueta",
              "v": "Desativada",
              "cor": "cinza"
            },
            {
              "t": "texto",
              "v": " não é oferecida."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "figura",
          "arquivo": "fig-34.jpg",
          "alt": "Janela Nova Campanha preenchida",
          "numero": "32",
          "legenda": [
            {
              "t": "forte",
              "v": "Nova campanha."
            },
            {
              "t": "texto",
              "v": " O desconto máximo dela substitui o teto do sistema, só para negociações criadas com ela."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "subtitulo",
          "texto": "Formas de pagamento"
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "texto",
              "v": "É o catálogo do que a equipe pode oferecer. "
            },
            {
              "t": "forte",
              "v": "Se não está aqui e habilitada, não aparece na negociação."
            }
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-27.jpg",
          "alt": "Catálogo de formas de pagamento",
          "numero": "33",
          "legenda": [
            {
              "t": "forte",
              "v": "Catálogo."
            },
            {
              "t": "texto",
              "v": " "
            },
            {
              "t": "forte",
              "v": "Automático"
            },
            {
              "t": "texto",
              "v": " gera cobrança e link; "
            },
            {
              "t": "forte",
              "v": "Manual"
            },
            {
              "t": "texto",
              "v": " é controlado por fora e confirmado por comprovante."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "figura",
          "arquivo": "fig-28.jpg",
          "alt": "Janela de cadastro de forma de pagamento",
          "numero": "34",
          "legenda": [
            {
              "t": "forte",
              "v": "Cadastro."
            },
            {
              "t": "texto",
              "v": " Cartão de crédito exige escolher quem processa; sem isso a linha fica marcada como "
            },
            {
              "t": "etiqueta",
              "v": "Sem gateway",
              "cor": "vermelha"
            },
            {
              "t": "texto",
              "v": " e não cobra."
            }
          ],
          "largura": 1600,
          "altura": 900
        }
      ]
    },
    {
      "id": "s10",
      "numero": "10",
      "titulo": "Painel e notificações",
      "blocos": [
        {
          "t": "figura",
          "arquivo": "fig-05.jpg",
          "alt": "Dashboard com os cinco indicadores da carteira",
          "numero": "35",
          "legenda": [
            {
              "t": "forte",
              "v": "Dashboard."
            },
            {
              "t": "texto",
              "v": " O Operador vê só a própria carteira; os demais podem filtrar por operador."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "figura",
          "arquivo": "fig-06.jpg",
          "alt": "Gráficos de evolução da inadimplência e distribuição por status",
          "numero": "36",
          "legenda": [
            {
              "t": "forte",
              "v": "Evolução e distribuição."
            },
            {
              "t": "texto",
              "v": " Abaixo, as barras de taxa de recuperação e de negociações sobre o total."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "texto",
              "v": "O sino avisa a liderança quando algo pede atenção:"
            }
          ]
        },
        {
          "t": "tabela",
          "matriz": false,
          "cabecalho": [
            [
              {
                "t": "texto",
                "v": "Aviso"
              }
            ],
            [
              {
                "t": "texto",
                "v": "Quando dispara"
              }
            ]
          ],
          "linhas": [
            [
              [
                {
                  "t": "forte",
                  "v": "Desconto acima do limite aguardando aprovação"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Operador criou negociação passando do teto. Vai primeiro à liderança de Cobrança; sem liderança cadastrada, cai para gestores e administradores."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Novo cliente cadastrado"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Aluno entrou na base."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Acordo fechado"
                },
                {
                  "t": "texto",
                  "v": " · "
                },
                {
                  "t": "forte",
                  "v": "Negociação concluída"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Acordo aceito, ou totalmente pago."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Negociação encerrada"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Alguém encerrou um acordo — com o motivo."
                }
              ]
            ]
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-35.jpg",
          "alt": "Painel de notificações aberto com avisos não lidos",
          "numero": "37",
          "legenda": [
            {
              "t": "forte",
              "v": "Notificações."
            },
            {
              "t": "texto",
              "v": " Clicar marca como lida e leva à tela de origem."
            }
          ],
          "largura": 1600,
          "altura": 900
        }
      ]
    },
    {
      "id": "s11",
      "numero": "11",
      "titulo": "Usuários e permissões",
      "blocos": [
        {
          "t": "nota",
          "variante": "importante",
          "rotulo": "Não existe \"criar usuário\"",
          "corpo": [
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "A conta nasce do "
                },
                {
                  "t": "forte",
                  "v": "primeiro login corporativo"
                },
                {
                  "t": "texto",
                  "v": ", já como Operador. Só depois disso a pessoa aparece em "
                },
                {
                  "t": "forte",
                  "v": "Usuários"
                },
                {
                  "t": "texto",
                  "v": ", para ter perfil e time ajustados. Não há como pré-cadastrar ninguém."
                }
              ]
            }
          ]
        },
        {
          "t": "passos",
          "itens": [
            [
              {
                "t": "texto",
                "v": "Confirme com o TI que a conta corporativa dela está autorizada."
              }
            ],
            [
              {
                "t": "texto",
                "v": "Peça que ela abra o sistema e entre com "
              },
              {
                "t": "forte",
                "v": "Entrar com Google"
              },
              {
                "t": "texto",
                "v": "."
              }
            ],
            [
              {
                "t": "texto",
                "v": "Em "
              },
              {
                "t": "forte",
                "v": "Usuários"
              },
              {
                "t": "texto",
                "v": ", busque a pessoa e clique em "
              },
              {
                "t": "forte",
                "v": "Editar"
              },
              {
                "t": "texto",
                "v": "."
              }
            ],
            [
              {
                "t": "texto",
                "v": "Preencha o "
              },
              {
                "t": "forte",
                "v": "Time"
              },
              {
                "t": "texto",
                "v": " — é ele que define se ela aparece nesta tela, se entra nos filtros de operador e se recebe pedido de aprovação como liderança de Cobrança."
              }
            ],
            [
              {
                "t": "texto",
                "v": "Escolha a "
              },
              {
                "t": "forte",
                "v": "Função"
              },
              {
                "t": "texto",
                "v": ". As permissões se ajustam ao padrão do perfil."
              }
            ],
            [
              {
                "t": "texto",
                "v": "Se a comissão dela for diferente, preencha a "
              },
              {
                "t": "forte",
                "v": "taxa individual"
              },
              {
                "t": "texto",
                "v": ". Vazio usa o padrão."
              }
            ],
            [
              {
                "t": "forte",
                "v": "Salvar"
              },
              {
                "t": "texto",
                "v": "."
              }
            ]
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-37.jpg",
          "alt": "Lista de usuários com funções e status",
          "numero": "38",
          "legenda": [
            {
              "t": "forte",
              "v": "Usuários."
            },
            {
              "t": "texto",
              "v": " A tela mostra só os setores ligados à cobrança — Administrativo, CEO, Cobrança, Financeiro e TEI."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "figura",
          "arquivo": "fig-38.jpg",
          "alt": "Janela de edição de usuário com permissões e taxa de comissão",
          "numero": "39",
          "legenda": [
            {
              "t": "forte",
              "v": "Editar usuário."
            },
            {
              "t": "texto",
              "v": " Marcar uma permissão cria "
            },
            {
              "t": "forte",
              "v": "exceção individual"
            },
            {
              "t": "texto",
              "v": ", que vence o padrão do perfil nos dois sentidos."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "nota",
          "variante": "dica",
          "rotulo": "Para tirar o acesso",
          "corpo": [
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "Desmarque "
                },
                {
                  "t": "forte",
                  "v": "Usuário Ativo"
                },
                {
                  "t": "texto",
                  "v": ". Não exclua a conta: desativando, o histórico do que ela fez continua íntegro na Auditoria — que é exatamente o que você quer."
                }
              ]
            }
          ]
        },
        {
          "t": "subtitulo",
          "texto": "O que cada perfil faz"
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "marca",
              "v": "L"
            },
            {
              "t": "texto",
              "v": " consulta "
            },
            {
              "t": "marca",
              "v": "C"
            },
            {
              "t": "texto",
              "v": " cria, edita ou exclui "
            },
            {
              "t": "marca",
              "v": "X"
            },
            {
              "t": "texto",
              "v": " sem acesso"
            }
          ]
        },
        {
          "t": "tabela",
          "matriz": true,
          "cabecalho": [
            [
              {
                "t": "texto",
                "v": "Tarefa"
              }
            ],
            [
              {
                "t": "texto",
                "v": "Operador"
              }
            ],
            [
              {
                "t": "texto",
                "v": "Gestor"
              }
            ],
            [
              {
                "t": "texto",
                "v": "Admin"
              }
            ],
            [
              {
                "t": "texto",
                "v": "Dev"
              }
            ]
          ],
          "linhas": [
            [
              [
                {
                  "t": "texto",
                  "v": "Painel inicial"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                },
                {
                  "t": "texto",
                  "v": "¹"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Inadimplentes — consultar"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                },
                {
                  "t": "texto",
                  "v": "¹"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Inadimplentes — cadastrar"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Inadimplentes — editar cadastro"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "X"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Inadimplentes — excluir e importar"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "X"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Blacklist — marcar e remover"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "X"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Endereços do aluno"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Dívidas e parcelas"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                },
                {
                  "t": "texto",
                  "v": "²"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Notas do aluno e da negociação"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                },
                {
                  "t": "texto",
                  "v": "³"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Negociações — consultar"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                },
                {
                  "t": "texto",
                  "v": "¹"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Negociações — criar"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Aprovar ou recusar desconto"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "X"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Aprovar manualmente (dar por paga)"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "X"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Encerrar com motivo · Arquivar"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "X"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Descartar e restaurar"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "X"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                },
                {
                  "t": "texto",
                  "v": "⁴"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Emitir cobrança e gerar link"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Cancelar cobrança"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "X"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "X"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Confirmar recebimento manual"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "X"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Comprovantes — enviar"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Comprovantes — fila e validação"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "X"
                },
                {
                  "t": "texto",
                  "v": "⁵"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Comissões — consultar"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                },
                {
                  "t": "texto",
                  "v": "⁶"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Comissões — regras e taxa individual"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "X"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                },
                {
                  "t": "texto",
                  "v": "⁷"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Campanhas · Formas de pagamento"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "X"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Configurações"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "X"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Usuários — consultar"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "X"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Usuários — editar e permissões"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "X"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "X"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "C"
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Auditoria"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "X"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "X"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                }
              ],
              [
                {
                  "t": "marca",
                  "v": "L"
                }
              ]
            ]
          ]
        },
        {
          "t": "lista",
          "ordenada": true,
          "itens": [
            [
              {
                "t": "texto",
                "v": "Somente a própria carteira."
              }
            ],
            [
              {
                "t": "texto",
                "v": "Excluir e restaurar dívida são de Administrador e Dev."
              }
            ],
            [
              {
                "t": "texto",
                "v": "Cada pessoa apaga as próprias notas; Gestor e Administrador apagam as de qualquer um."
              }
            ],
            [
              {
                "t": "texto",
                "v": "O Gestor vê a lista de descartadas, mas não descarta nem restaura."
              }
            ],
            [
              {
                "t": "texto",
                "v": "A fila lista a base toda, então não aparece para quem é escopado à própria carteira. Enviar comprovante ele continua podendo, pela negociação."
              }
            ],
            [
              {
                "t": "texto",
                "v": "Só as próprias, em "
              },
              {
                "t": "forte",
                "v": "Minhas Comissões"
              },
              {
                "t": "texto",
                "v": "."
              }
            ],
            [
              {
                "t": "texto",
                "v": "A taxa individual do usuário é de Administrador e Dev."
              }
            ]
          ]
        },
        {
          "t": "nota",
          "variante": "importante",
          "rotulo": "A regra de escopo do Operador",
          "corpo": [
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "O Operador vê apenas:"
                }
              ]
            },
            {
              "t": "lista",
              "ordenada": false,
              "itens": [
                [
                  {
                    "t": "texto",
                    "v": "os alunos que "
                  },
                  {
                    "t": "forte",
                    "v": "ele cadastrou"
                  },
                  {
                    "t": "texto",
                    "v": ";"
                  }
                ],
                [
                  {
                    "t": "texto",
                    "v": "os alunos com quem "
                  },
                  {
                    "t": "forte",
                    "v": "ele já negocia"
                  },
                  {
                    "t": "texto",
                    "v": ", mesmo que outro tenha cadastrado;"
                  }
                ],
                [
                  {
                    "t": "texto",
                    "v": "os alunos "
                  },
                  {
                    "t": "forte",
                    "v": "livres"
                  },
                  {
                    "t": "texto",
                    "v": " — sem negociação aberta com ninguém."
                  }
                ]
              ]
            },
            {
              "t": "paragrafo",
              "texto": [
                {
                  "t": "texto",
                  "v": "A carteira de um colega é invisível para ele; a carteira livre é comum a todos. Isso vale em todas as telas — lista, negociações, pagamentos, painel e comissões."
                }
              ]
            }
          ]
        }
      ]
    },
    {
      "id": "s12",
      "numero": "12",
      "titulo": "Configurações e auditoria",
      "blocos": [
        {
          "t": "acesso",
          "rotulo": "Configurações",
          "perfis": [
            {
              "nome": "Operador",
              "tem": false
            },
            {
              "nome": "Gestor",
              "tem": true
            },
            {
              "nome": "Administrador",
              "tem": true
            },
            {
              "nome": "Dev",
              "tem": true
            }
          ]
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "texto",
              "v": "Quatro parâmetros mudam de verdade o comportamento do sistema. O resto é registro de informação da empresa."
            }
          ]
        },
        {
          "t": "tabela",
          "matriz": false,
          "cabecalho": [
            [
              {
                "t": "texto",
                "v": "Parâmetro"
              }
            ],
            [
              {
                "t": "texto",
                "v": "Efeito"
              }
            ]
          ],
          "linhas": [
            [
              [
                {
                  "t": "forte",
                  "v": "Desconto Máximo Aprovado Automaticamente (%)"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Até esse percentual o desconto passa direto. Acima, exige aprovação da liderança de Cobrança. "
                },
                {
                  "t": "forte",
                  "v": "Não é o teto do desconto"
                },
                {
                  "t": "texto",
                  "v": " — é o limite da aprovação automática."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Multa por Atraso (%)"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Percentual cobrado uma vez sobre a parcela vencida."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Juros por Faixa de Tempo em Atraso"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "A taxa mensal muda conforme o tempo de atraso. Cada faixa cobra a própria taxa "
                },
                {
                  "t": "forte",
                  "v": "só sobre os dias que caem nela"
                },
                {
                  "t": "texto",
                  "v": " — as faixas não se acumulam."
                }
              ]
            ]
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-39.jpg",
          "alt": "Configurações: dados da empresa e limite de desconto",
          "numero": "40",
          "legenda": [
            {
              "t": "forte",
              "v": "Dados da empresa e desconto."
            },
            {
              "t": "texto",
              "v": " O campo de desconto traz a explicação da regra logo abaixo dele."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "figura",
          "arquivo": "fig-40.jpg",
          "alt": "Configurações: multa e faixas de juros por tempo de atraso",
          "numero": "41",
          "legenda": [
            {
              "t": "forte",
              "v": "Multa e juros."
            },
            {
              "t": "texto",
              "v": " A última faixa nunca tem teto de dias — é o \"acima disso, cobrar\"."
            }
          ],
          "largura": 1600,
          "altura": 900
        },
        {
          "t": "subtitulo",
          "texto": "Auditoria"
        },
        {
          "t": "acesso",
          "rotulo": "Quem acessa",
          "perfis": [
            {
              "nome": "Operador",
              "tem": false
            },
            {
              "nome": "Gestor",
              "tem": false
            },
            {
              "nome": "Administrador",
              "tem": true
            },
            {
              "nome": "Dev",
              "tem": true
            }
          ]
        },
        {
          "t": "paragrafo",
          "texto": [
            {
              "t": "texto",
              "v": "O histórico de quem fez o quê, quando, em qual módulo. Busca por usuário, ação ou detalhe, com filtro de módulo, ação e período."
            }
          ]
        },
        {
          "t": "figura",
          "arquivo": "fig-36.jpg",
          "alt": "Tela de auditoria com registros de ações de vários usuários",
          "numero": "42",
          "legenda": [
            {
              "t": "forte",
              "v": "Auditoria."
            },
            {
              "t": "texto",
              "v": " Detalhe longo aparece cortado — passe o mouse para ver o registro completo."
            }
          ],
          "largura": 1600,
          "altura": 900
        }
      ]
    },
    {
      "id": "s13",
      "numero": "13",
      "titulo": "Quando algo dá errado",
      "blocos": [
        {
          "t": "resumo",
          "texto": [
            {
              "t": "texto",
              "v": "As mensagens que o sistema devolve, o que cada uma quer dizer, e o que fazer. Cada linha termina em algo que você mesmo executa — ou em abrir chamado."
            }
          ]
        },
        {
          "t": "tabela",
          "matriz": false,
          "cabecalho": [
            [
              {
                "t": "texto",
                "v": "A mensagem"
              }
            ],
            [
              {
                "t": "texto",
                "v": "Por quê"
              }
            ],
            [
              {
                "t": "texto",
                "v": "O que fazer"
              }
            ]
          ],
          "linhas": [
            [
              [
                {
                  "t": "texto",
                  "v": "\"Não é possível registrar negociação: cliente na blacklist\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "O aluno está na blacklist — a empresa decidiu parar de cobrar. A mensagem traz o motivo entre parênteses."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Não insista nem tente por outro caminho: cobrança e link também estão bloqueados. Se acha que a marca não vale mais, peça revisão a um Gestor ou Administrador."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"Acesso negado: permissão insuficiente\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Seu perfil não permite a ação."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Peça a um Gestor ou Administrador. Se você deveria poder, peça revisão da sua "
                },
                {
                  "t": "forte",
                  "v": "Função"
                },
                {
                  "t": "texto",
                  "v": "."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"Já existe um cliente com este CPF/CNPJ\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "O aluno já está cadastrado."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Busque pelo CPF na lista. Se não aparecer, está na carteira de outro operador."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"Salve a negociação como rascunho primeiro.\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Você tentou gerar cobrança antes de registrar."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Clique em "
                },
                {
                  "t": "forte",
                  "v": "Salvar como Rascunho"
                },
                {
                  "t": "texto",
                  "v": " e depois em "
                },
                {
                  "t": "forte",
                  "v": "Gerar Links"
                },
                {
                  "t": "texto",
                  "v": "."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"Selecione pelo menos uma parcela em aberto…\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Nada foi marcado."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Marque as parcelas do acordo."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"Parcelas já cobertas por outra negociação ativa…\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Alguma parcela já está em outro acordo aberto."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Desmarque essas parcelas, ou encerre a negociação anterior."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"Desconto acima do limite aguardando aprovação…\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Passou do teto de aprovação automática."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Avise a liderança e aguarde, ou reduza o desconto."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"Valor mínimo por parcela é R$ 10,00\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "O parcelamento gerou parcela abaixo do mínimo."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Reduza o número de parcelas ou aumente o valor."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"Valor proposto não pode exceder 110%…\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "A proposta passou do teto permitido."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Reduza o valor total. O máximo em reais aparece no resumo."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"É necessário validar ao menos um comprovante…\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Tentou dar baixa antes da validação."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Anexe o comprovante e peça a validação. Só depois confirme."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"Esta cobrança não pode mais ser cancelada.\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Já foi paga, cancelada ou estornada."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Nada a fazer. Se o dinheiro precisa voltar, trate o estorno com o financeiro."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"Link de pagamento inválido ou expirado\" (o aluno reclama)"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "O link venceu ou a cobrança foi cancelada."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Confira o status. Se expirou, gere nova cobrança e mande o link novo."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"Não foi possível arquivar a negociação.\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Só concluída ou cancelada pode ser arquivada."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Encerre ou conclua antes de arquivar."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"Selecione um gateway para o método Cartão de Crédito.\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Falta definir quem processa o cartão."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Em "
                },
                {
                  "t": "forte",
                  "v": "Formas de Pagamento"
                },
                {
                  "t": "texto",
                  "v": ", edite a forma e escolha o processador."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"CEP não encontrado\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "O CEP não existe na base de consulta."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Confira o número; se estiver certo, preencha o endereço à mão."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Não encontro o botão "
                },
                {
                  "t": "forte",
                  "v": "Editar"
                },
                {
                  "t": "texto",
                  "v": " no perfil do aluno"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Alterar cadastro é de Gestor, Admin e Dev."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Peça a alteração. Os "
                },
                {
                  "t": "forte",
                  "v": "Endereços"
                },
                {
                  "t": "texto",
                  "v": " você continua podendo editar."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "A tela de "
                },
                {
                  "t": "forte",
                  "v": "Pagamentos"
                },
                {
                  "t": "texto",
                  "v": " está vazia"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Ela lê o modelo antigo de link."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Veja as cobranças pela negociação: "
                },
                {
                  "t": "forte",
                  "v": "Ver Links"
                },
                {
                  "t": "texto",
                  "v": "."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "Procuro um colega em "
                },
                {
                  "t": "forte",
                  "v": "Usuários"
                },
                {
                  "t": "texto",
                  "v": " e não acho"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "A tela mostra só setores da cobrança, e a conta só existe após o primeiro login."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Confira o setor e se ele já entrou alguma vez."
                }
              ]
            ],
            [
              [
                {
                  "t": "texto",
                  "v": "\"Erro interno do servidor\""
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Falha do sistema."
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Não repita várias vezes. Abra chamado com o TI informando a tela, o horário e o que você fazia."
                }
              ]
            ]
          ]
        }
      ]
    },
    {
      "id": "s14",
      "numero": "14",
      "titulo": "Glossário",
      "blocos": [
        {
          "t": "resumo",
          "texto": [
            {
              "t": "texto",
              "v": "Os termos que aparecem na tela e o que significam aqui dentro."
            }
          ]
        },
        {
          "t": "tabela",
          "matriz": false,
          "cabecalho": [
            [
              {
                "t": "texto",
                "v": "Termo"
              }
            ],
            [
              {
                "t": "texto",
                "v": "O que é"
              }
            ]
          ],
          "linhas": [
            [
              [
                {
                  "t": "forte",
                  "v": "Acréscimo"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Quando o valor negociado fica acima da dívida — parcelamento com juros. O sistema aceita até 110%."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Adimplente"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Aluno que não deve mais nada."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Arquivar"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Esconder da lista uma negociação já encerrada. Não apaga."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Blacklist"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Marca que suspende a cobrança de um aluno por decisão da empresa (falecimento, ação judicial, pedido de não-contato). Bloqueia negociação, cobrança e link novos; não cancela o que já existe. Só Gestor, Administrador e Dev marcam, sempre com motivo."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Carteira"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Os alunos de um operador: os que ele cadastrou e os com quem já negocia."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Cobrança"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "O pedido de pagamento gerado pela negociação. Uma por forma de pagamento."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Cobrança manual"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Não processada automaticamente: o pagamento acontece por fora e se confirma por comprovante."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Comprovante"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Evidência do pagamento. Precisa ser validado antes de autorizar a baixa."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Data Última Cobrança"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "No perfil do aluno: quando foi emitida a cobrança mais recente para ele, em qualquer forma de pagamento, inclusive uma depois cancelada. Não é a data do último contato."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Descartar"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Tirar a negociação da lista, de forma reversível. Não devolve parcelas."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Encerrar"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Cancelar o acordo, devolver as parcelas e registrar o motivo."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Estornado"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Cobrança que foi paga e depois devolvida — diferente de cancelada, que nunca foi paga."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Gateway"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "A empresa que processa o pagamento (Asaas, Cielo, PayPal). É ela que gera o PIX, o boleto ou a tela de cartão."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Inadimplente"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Aluno com ao menos uma parcela vencida e não paga."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Juros por faixa"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Taxa mensal de atraso que muda conforme o tempo. Cada faixa cobra só sobre os dias que caem nela."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Negociação"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "O acordo: quais parcelas, com quanto de desconto, em quantas vezes, por qual forma."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Parcela"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Cada parte de uma dívida, com vencimento e valor próprios."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Rascunho"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "A negociação registrada, antes de as cobranças serem geradas."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Recuperado"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "O valor que efetivamente entrou. É a base da comissão."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Saldo remanescente"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "O que falta receber: valor negociado menos o recuperado."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Título"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Outro nome para dívida."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Trava de carteira"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "Bloqueio que impede dois operadores de negociarem com o mesmo aluno ao mesmo tempo."
                }
              ]
            ],
            [
              [
                {
                  "t": "forte",
                  "v": "Valor em aberto"
                }
              ],
              [
                {
                  "t": "texto",
                  "v": "O que o aluno deve hoje, já com multa e juros de atraso."
                }
              ]
            ]
          ]
        }
      ]
    }
  ],
  "rodape": [
    [
      {
        "t": "forte",
        "v": "Guia de uso do TradeScore"
      },
      {
        "t": "texto",
        "v": " · versão 1.3 · uso interno da TradeStars. As telas deste guia foram capturadas com "
      },
      {
        "t": "forte",
        "v": "dados fictícios"
      },
      {
        "t": "texto",
        "v": ": nenhum nome, e-mail, documento ou valor aqui pertence a aluno real."
      }
    ],
    [
      {
        "t": "texto",
        "v": "Duas limitações estão registradas em caixa vermelha ao longo do texto — a tela de "
      },
      {
        "t": "forte",
        "v": "Pagamentos"
      },
      {
        "t": "texto",
        "v": ", que não lista as cobranças do fluxo atual, e a diferença de validação de CPF entre cadastro manual e importação. O levantamento completo de pontos a melhorar vive no documento técnico, endereçado ao time de produto."
      }
    ]
  ]
};
