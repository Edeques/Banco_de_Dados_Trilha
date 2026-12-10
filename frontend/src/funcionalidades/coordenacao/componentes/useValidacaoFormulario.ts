import { useState } from 'react';

export const INTEIRO_MAXIMO = 2147483647;

export function useValidacaoFormulario(mensagensNumericas?: Readonly<Record<string, string>>) {
  const [erro, definirErro] = useState<{ id: string; mensagem: string }>();

  function validar(formulario: HTMLFormElement) {
    for (const campo of formulario.querySelectorAll('input[required]')) {
      if (!(campo instanceof HTMLInputElement) || !campo.willValidate) continue;
      const rotulo = campo.labels?.[0]?.textContent?.trim() ?? 'Campo';
      const { validity } = campo;
      let mensagem = '';
      if (validity.badInput || validity.stepMismatch || validity.rangeUnderflow || validity.rangeOverflow) {
        mensagem = mensagensNumericas?.[campo.id] ?? `${rotulo} deve ser um número inteiro entre ${campo.min} e ${campo.max}.`;
      } else if (validity.tooLong || (campo.maxLength >= 0 && campo.value.length > campo.maxLength)) {
        mensagem = `${rotulo} deve ter até ${campo.maxLength} caracteres.`;
      } else if (!campo.value.trim()) {
        mensagem = `Preencha o campo ${rotulo}.`;
      }
      if (mensagem) {
        definirErro({ id: campo.id, mensagem });
        campo.focus();
        return false;
      }
    }
    definirErro(undefined);
    return true;
  }

  return {
    erro: erro?.mensagem ?? '',
    validar,
    limpar: () => definirErro(undefined),
    atributos: (id: string) => ({
      'aria-invalid': erro?.id === id || undefined,
      'aria-describedby': erro?.id === id ? 'coord-erro-campo' : undefined,
    }),
  };
}
