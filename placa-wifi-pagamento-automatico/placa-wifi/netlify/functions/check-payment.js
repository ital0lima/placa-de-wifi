// Confere com a própria InfinitePay se um pagamento foi feito de verdade,
// e qual plano ele libera — decidido pelo VALOR que a InfinitePay confirma
// que foi pago, nunca por um parâmetro que vem do navegador. É isso que
// impede alguém de "enganar" o site e liberar sem pagar.

const HANDLE = 'italo-araujo-95e'; // sua InfiniteTag, sem o $

// mesmos preços do create-link.js — usados aqui só pra conferir que o
// valor pago bate com o tier que o order_nsu diz que era.
const PRECOS = {
  basico: 990,
  limpo: 1990,
  doacao5: 500,
  doacao10: 1000,
  doacao20: 2000
};

exports.handler = async function (event) {
  const params = event.queryStringParameters || {};
  const { order_nsu, transaction_nsu, slug } = params;

  if (!order_nsu || !transaction_nsu || !slug) {
    return resposta(400, { error: 'Faltam parâmetros do retorno da InfinitePay' });
  }

  try {
    const resp = await fetch('https://api.checkout.infinitepay.io/payment_check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle: HANDLE, order_nsu, transaction_nsu, slug })
    });
    const texto = await resp.text();
    let data = null;
    try { data = JSON.parse(texto); } catch (e) { /* segue com null */ }

    if (!resp.ok || !data) {
      console.error('InfinitePay /payment_check falhou', resp.status, texto);
      return resposta(502, { error: 'A InfinitePay recusou a consulta' });
    }

    const pago = data.success !== false && data.paid === true;
    const valor = typeof data.paid_amount === 'number' ? data.paid_amount : data.amount;

    // O próprio order_nsu diz o que esse link era (ex: "limpo-173..." ou
    // "doacao10-173..."), porque é a gente mesmo quem gera esse prefixo no
    // create-link.js. Isso é mais seguro e mais correto do que adivinhar
    // só pelo valor pago: um valor pequeno de doação não vira "pagamento
    // não reconhecido" e um valor que coincida com outro plano não libera
    // o que não devia, porque sempre conferimos o valor contra o preço
    // esperado daquele tier específico.
    const prefixo = String(order_nsu).split('-')[0];
    const ehDoacao = prefixo.indexOf('doacao') === 0;
    const precoEsperado = PRECOS[prefixo];

    if (ehDoacao) {
      const confirmado = !!(pago && typeof valor === 'number' && valor > 0);
      return resposta(200, { paid: confirmado, isDonation: true, amount: valor });
    }

    let tier = null;
    if (pago && precoEsperado && typeof valor === 'number' && valor >= precoEsperado) {
      tier = prefixo;
    } else if (pago && typeof valor === 'number') {
      // fallback pro jeito antigo (só por faixa de valor), só pra não
      // quebrar um link antigo que já estivesse em andamento
      if (valor >= 1990) tier = 'limpo';
      else if (valor >= 990) tier = 'basico';
    }

    return resposta(200, { paid: !!(pago && tier), tier, amount: valor });
  } catch (e) {
    console.error('Erro ao consultar a InfinitePay:', e);
    return resposta(500, { error: 'Falha ao falar com a InfinitePay' });
  }
};

function resposta(statusCode, obj) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(obj)
  };
}
