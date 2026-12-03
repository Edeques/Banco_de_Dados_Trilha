import { useEffect, useRef } from 'react';
import { Botao } from '../../../componentes/Botao';
import { CampoFlutuante } from '../../../componentes/CampoFlutuante';
import { AvisoAcesso } from '../../autenticacao/componentes/AvisoAcesso';
import type { DadosMatriz } from '../repositorioMatrizes';
import { INTEIRO_MAXIMO, useValidacaoFormulario } from './useValidacaoFormulario';

interface Propriedades {
  matriz?: DadosMatriz;
  ocupado: boolean;
  bloqueado: boolean;
  aoSalvar: (dados: DadosMatriz) => void;
}

export function FormularioMatriz({ matriz, ocupado, bloqueado, aoSalvar }: Propriedades) {
  const formulario = useRef<HTMLFormElement>(null);
  const validacao = useValidacaoFormulario();
  useEffect(() => {
    formulario.current?.reset();
  }, [matriz?.titulo, matriz?.ano, matriz?.qtd_optativas_necessarias]);

  return (
    <form ref={formulario} className="coord-form" noValidate onInput={validacao.limpar} onSubmit={evento => {
      evento.preventDefault();
      if (bloqueado || ocupado || !validacao.validar(evento.currentTarget)) return;
      const campos = new FormData(evento.currentTarget);
      aoSalvar({
        titulo: String(campos.get('titulo')).trim(),
        ano: Number(campos.get('ano')),
        qtd_optativas_necessarias: Number(campos.get('meta')),
      });
    }}>
      <fieldset className="coord-campos" disabled={ocupado}>
        <legend className="coord-form-legenda">Dados gerais</legend>
        <CampoFlutuante id="matriz-titulo" name="titulo" rotulo="Nome" className="coord-largura"
          {...validacao.atributos('matriz-titulo')} required
          maxLength={255} defaultValue={matriz?.titulo} readOnly={bloqueado} />
        <CampoFlutuante id="matriz-ano" name="ano" rotulo="Ano" type="number" required
          {...validacao.atributos('matriz-ano')}
          min={1} max={INTEIRO_MAXIMO} defaultValue={matriz?.ano} readOnly={bloqueado} />
        <CampoFlutuante id="matriz-meta" name="meta" rotulo="Meta de optativas" type="number" required
          {...validacao.atributos('matriz-meta')}
          min={0} max={INTEIRO_MAXIMO} defaultValue={matriz?.qtd_optativas_necessarias ?? 0}
          readOnly={bloqueado} />
      </fieldset>
      <AvisoAcesso id="coord-erro-campo" mensagem={validacao.erro} />
      {!bloqueado && <div className="coord-acoes">
        <Botao type="submit" disabled={ocupado}>
          {ocupado ? 'Salvando…' : matriz ? 'Salvar alterações' : 'Criar matriz'}
        </Botao>
      </div>}
    </form>
  );
}
