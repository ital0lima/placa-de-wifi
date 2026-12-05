// Cria um link de pagamento na InfinitePay (cartão ou Pix) pra um dos
// dois planos da Placa de Wi-Fi. Roda no servidor (Netlify Functions),
// nunca no navegador do cliente — é por isso que o preço cobrado é
// sempre o que está aqui embaixo, nunca o que vier do navegador.

const HANDLE = 'italo-araujo-95e'; // sua InfiniteTag, sem o $

// preço em centavos — tem que bater com o que a payment_check devolve.
// As "doacaoN" não liberam nada sozinhas: são só um apoio voluntário de
// quem já pagou e quer gerar mais placas (outro negócio, por exemplo).
const PRECOS = {
  basico:   { preco: 990,  descricao: 'Placa de Wi-Fi - com assinatura' },
  limpo:    { preco: 1990, descricao: 'Placa de Wi-Fi - totalmente limpa' },
  doacao5:  { preco: 500,  descricao: 'Apoio voluntario - Placa de Wi-Fi' },
  doacao10: { preco: 1000, descricao: 'Apoio voluntario - Placa de Wi-Fi' },
  doacao20: { preco: 2000, descricao: 'Apoio voluntario - Placa de Wi-Fi' }
};

exports.handler = async function (event) {
  if (event.httpMethod !== 'POST') {
    return resposta(405, { error: 'Método não permitido' });
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch (e) {
    return resposta(400, { error: 'JSON inválido' });
  }

  const plano = PRECOS[body.tier];
  if (!plano) {
    return resposta(400, { error: 'Plano inválido' });
  }

  const origin = origemSegura(body.origin, event.headers);
  const orderNsu = body.tier + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);

  const payload = {
    handle: HANDLE,
    order_nsu: orderNsu,
    redirect_url: origin + '/',
    items: [
      { quantity: 1, price: plano.preco, description: plano.descricao }
    ]
  };

  try {
    const resp = await fetch('https://api.checkout.infinitepay.io/links', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const texto = await resp.text();
    let data = null;
    try { data = JSON.parse(texto); } catch (e) { /* segue com null */ }

    if (!resp.ok || !data) {
      console.error('InfinitePay /links falhou', resp.status, texto);
      return resposta(502, { error: 'A InfinitePay recusou o pedido de link' });
    }

    // o nome exato do campo não está documentado publicamente — aceitamos
    // as variações mais prováveis e devolvemos o corpo cru se nenhuma bater,
    // pra dar pra corrigir rápido olhando os logs da function no Netlify.
    const url = data.url || data.checkout_url || data.payment_url || data.link
      || (data.data && (data.data.url || data.data.checkout_url));

    if (!url) {
      console.error('InfinitePay /links sem campo de URL reconhecido:', texto);
      return resposta(502, { error: 'Resposta da InfinitePay sem link de pagamento' });
    }

    return resposta(200, { url, order_nsu: orderNsu });
  } catch (e) {
    console.error('Erro ao chamar a InfinitePay:', e);
    return resposta(500, { error: 'Falha ao falar com a InfinitePay' });
  }
};

function origemSegura(origemDoCliente, headers) {
  if (typeof origemDoCliente === 'string' && /^https?:\/\/[^/]+$/.test(origemDoCliente)) {
    return origemDoCliente;
  }
  const h = headers || {};
  const host = h.host || h.Host || '';
  const proto = (h['x-forwarded-proto'] || 'https').split(',')[0];
  return proto + '://' + host;
}

function resposta(statusCode, obj) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(obj)
  };
}
