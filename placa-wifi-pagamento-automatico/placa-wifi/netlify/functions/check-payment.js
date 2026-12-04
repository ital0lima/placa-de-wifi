// Confere com a própria InfinitePay se um pagamento foi feito de verdade,
// e qual plano ele libera — decidido pelo VALOR que a InfinitePay confirma
// que foi pago, nunca por um parâmetro que vem do navegador. É isso que
// impede alguém de "enganar" o site e liberar sem pagar.

const HANDLE = 'italo-araujo-95e'; // sua InfiniteTag, sem o $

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

    let tier = null;
    if (pago && typeof valor === 'number') {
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
