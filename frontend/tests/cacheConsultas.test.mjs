import assert from 'node:assert/strict';
import test from 'node:test';
import { CacheConsultas } from '../src/infraestrutura/cacheConsultas.ts';

test('reutiliza uma resposta válida e consulta novamente quando vence', async contexto => {
  let agora = 0;
  contexto.mock.method(Date, 'now', () => agora);
  const cache = new CacheConsultas({ validadeMs: 60 });
  let chamadas = 0;
  const carregar = async () => ++chamadas;

  assert.equal(await cache.consultar('curso', carregar), 1);
  agora = 59;
  assert.equal(await cache.consultar('curso', carregar), 1);
  agora = 60;
  assert.equal(await cache.consultar('curso', carregar), 2);
});

test('compartilha uma única consulta simultânea por chave', async () => {
  const cache = new CacheConsultas();
  const pendente = Promise.withResolvers();
  let chamadas = 0;
  const carregar = () => {
    chamadas++;
    return pendente.promise;
  };

  const primeiro = cache.consultar('curso', carregar);
  const segundo = cache.consultar('curso', carregar);
  await Promise.resolve();
  assert.equal(chamadas, 1);
  pendente.resolve('cursos');
  assert.deepEqual(await Promise.all([primeiro, segundo]), ['cursos', 'cursos']);
});

test('descarta uma falha e permite nova consulta', async () => {
  const cache = new CacheConsultas();
  await assert.rejects(cache.consultar('curso', async () => {
    throw new Error('Falha de rede');
  }), /Falha de rede/);
  assert.equal(await cache.consultar('curso', async () => 'recarregado'), 'recarregado');
});

test('invalida apenas a chave solicitada e limita a quantidade de resultados', async () => {
  const cache = new CacheConsultas({ limite: 2 });
  let chamadas = 0;
  const carregar = async () => ++chamadas;

  assert.equal(await cache.consultar('1', carregar), 1);
  assert.equal(await cache.consultar('2', carregar), 2);
  cache.invalidar('1');
  assert.equal(await cache.consultar('2', carregar), 2);
  assert.equal(await cache.consultar('1', carregar), 3);
  assert.equal(await cache.consultar('3', carregar), 4);
  assert.equal(await cache.consultar('2', carregar), 5);
});

test('uma resposta pendente invalidada não substitui a resposta da nova consulta', async () => {
  const cache = new CacheConsultas();
  const antiga = Promise.withResolvers();
  const primeira = cache.consultar('curso', () => antiga.promise);
  await Promise.resolve();
  cache.invalidar('curso');
  await assert.rejects(primeira, { name: 'AbortError' });

  assert.equal(await cache.consultar('curso', async () => 'novo valor'), 'novo valor');
  antiga.resolve('valor antigo');
  await antiga.promise;
  assert.equal(await cache.consultar('curso', async () => 'inesperado'), 'novo valor');
});

test('cancelar um consumidor preserva a consulta usada por outro', async () => {
  const cache = new CacheConsultas();
  const pendente = Promise.withResolvers();
  const controlador = new AbortController();
  const primeiro = cache.consultar('curso', sinal => {
    sinal.addEventListener('abort', () => pendente.reject(sinal.reason), { once: true });
    return pendente.promise;
  }, controlador.signal);
  const segundo = cache.consultar('curso', async () => 'consulta duplicada');
  await Promise.resolve();

  controlador.abort();
  await assert.rejects(primeiro, { name: 'AbortError' });
  pendente.resolve('cursos');
  assert.equal(await segundo, 'cursos');
  assert.equal(await cache.consultar('curso', async () => 'inesperado'), 'cursos');
});

test('cancelar o único consumidor aborta a consulta e impede armazenar sua resposta', async () => {
  const cache = new CacheConsultas();
  const pendente = Promise.withResolvers();
  const controlador = new AbortController();
  const inicio = Promise.withResolvers();
  const primeiro = cache.consultar('curso', sinal => {
    inicio.resolve(sinal);
    return pendente.promise;
  }, controlador.signal);

  const sinal = await inicio.promise;
  controlador.abort();
  assert.equal(sinal.aborted, true);
  await assert.rejects(primeiro, { name: 'AbortError' });
  pendente.resolve('cancelado');
  assert.equal(await cache.consultar('curso', async () => 'atual'), 'atual');
});
