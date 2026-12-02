import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { ErroApi } from '../src/infraestrutura/api.ts';

const mensagens = new URL(
  '../src/funcionalidades/autenticacao/mensagensAcesso.ts',
  import.meta.url
);

// O Vite resolve o import sem extensão; adaptar apenas este módulo no Node.
const registro = registerHooks({
  resolve(especificador, contexto, proximo) {
    if (contexto.parentURL === mensagens.href && especificador === '../../infraestrutura/api') {
      return proximo(`${especificador}.ts`, contexto);
    }
    return proximo(especificador, contexto);
  },
});

const { obterMensagemErroAcesso, obterMensagemErroCadastro } = await import(mensagens.href)
  .finally(() => registro.deregister());

test('login informa credenciais incorretas sem expor dados da resposta', () => {
  assert.match(obterMensagemErroAcesso(new ErroApi(401, { detail: 'dado interno' })), /E-mail ou senha incorretos/);
  assert.doesNotMatch(obterMensagemErroAcesso(new ErroApi(401, { detail: 'dado interno' })), /dado interno/);
});

test('login diferencia falha de conexão de indisponibilidade do servidor', () => {
  assert.match(obterMensagemErroAcesso(new TypeError('rede')), /entrar.*conexão.*tente novamente/);
  assert.match(obterMensagemErroAcesso(new ErroApi(502, null)), /entrar.*servidor.*Tente mais tarde/);
});

test('cadastro orienta a entrar quando o e-mail já está cadastrado', () => {
  assert.match(obterMensagemErroCadastro(new ErroApi(409, null)), /E-mail já cadastrado.*Entre/);
});

test('cadastro preserva mensagens de validação confirmada', () => {
  const mensagem = 'Selecione uma matriz curricular vigente.';
  assert.equal(obterMensagemErroCadastro(new ErroApi(400, { id_matriz_ativa: [mensagem] })), mensagem);
});

test('cadastro não afirma falha definitiva quando o resultado da escrita é incerto', () => {
  for (const erro of [new TypeError('rede'), new Error('resposta ilegível'), new ErroApi(408, null), new ErroApi(500, null)]) {
    assert.match(obterMensagemErroCadastro(erro), /confirmar o cadastro.*tente entrar antes de cadastrar novamente/);
  }
});

test('limite de solicitações orienta a aguardar em login e cadastro', () => {
  const erro = new ErroApi(429, null);
  for (const obterMensagem of [obterMensagemErroAcesso, obterMensagemErroCadastro]) {
    assert.match(obterMensagem(erro), /Muitas tentativas.*mais tarde/);
  }
});
