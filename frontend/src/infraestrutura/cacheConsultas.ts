interface Consulta<T> {
  controlador: AbortController;
  promessa: Promise<T>;
  consumidores: number;
  concluida: boolean;
}

export class CacheConsultas<T> {
  private readonly resultados = new Map<string, { valor: T; validoAte: number }>();
  private readonly consultas = new Map<string, Consulta<T>>();
  private readonly validadeMs: number;
  private readonly limite: number;

  constructor({ validadeMs = 60_000, limite = 64 } = {}) {
    this.validadeMs = validadeMs;
    this.limite = limite;
  }

  obter(chave: string, { aceitarVencido = false } = {}): T | undefined {
    const resultado = this.resultados.get(chave);
    if (resultado && (aceitarVencido || Date.now() < resultado.validoAte)) {
      return resultado.valor;
    }
  }

  async consultar(
    chave: string,
    carregar: (signal: AbortSignal) => Promise<T>,
    signal?: AbortSignal,
    { forcar = false } = {}
  ): Promise<T> {
    signal?.throwIfAborted();

    const resultado = this.resultados.get(chave);
    if (resultado) {
      if (forcar) resultado.validoAte = -Infinity;
      else if (Date.now() < resultado.validoAte) return resultado.valor;
    }

    const consulta = this.consultas.get(chave) ?? this.iniciar(chave, carregar);
    const compartilhado = consulta.controlador.signal;
    const espera = signal ? AbortSignal.any([signal, compartilhado]) : compartilhado;
    consulta.consumidores++;

    return new Promise((resolver, rejeitar) => {
      const concluir = () => {
        espera.removeEventListener('abort', cancelar);
        consulta.consumidores--;
        if (consulta.consumidores === 0 && this.consultas.get(chave) === consulta) {
          if (consulta.concluida) {
            this.consultas.delete(chave);
          } else {
            this.cancelar(chave);
          }
        }
      };

      const cancelar = () => {
        concluir();
        rejeitar(espera.reason);
      };

      espera.addEventListener('abort', cancelar, { once: true });

      consulta.promessa.then(valor => {
        if (!espera.aborted) {
          if (!consulta.concluida) {
            this.guardarResultado(chave, valor);
            consulta.concluida = true;
          }
          concluir();
          resolver(valor);
        }
      }, erro => {
        if (!espera.aborted) {
          consulta.concluida = true;
          concluir();
          rejeitar(erro);
        }
      });
    });
  }

  invalidar(chave?: string): void {
    if (chave === undefined) {
      this.resultados.clear();
    } else {
      this.resultados.delete(chave);
    }
    this.cancelar(chave);
  }

  expirar(chave?: string): void {
    if (chave === undefined) {
      for (const resultado of this.resultados.values()) resultado.validoAte = -Infinity;
    } else {
      const resultado = this.resultados.get(chave);
      if (resultado) resultado.validoAte = -Infinity;
    }
    this.cancelar(chave);
  }

  removerResultado(chave: string): void {
    this.resultados.delete(chave);
  }

  publicar(chave: string, valor: T, { revalidar = false } = {}): void {
    this.invalidar(chave);
    this.guardarResultado(chave, valor, revalidar ? -Infinity : Date.now() + this.validadeMs);
  }

  private cancelar(chave?: string): void {
    if (chave === undefined) {
      const pendentes = [...this.consultas.values()];
      this.consultas.clear();
      pendentes.forEach(consulta => consulta.controlador.abort());
    } else {
      const consulta = this.consultas.get(chave);
      this.consultas.delete(chave);
      consulta?.controlador.abort();
    }
  }

  private iniciar(chave: string, carregar: (signal: AbortSignal) => Promise<T>): Consulta<T> {
    const controlador = new AbortController();
    const { signal } = controlador;
    const promessa = Promise.resolve().then(() => {
      signal.throwIfAborted();
      return carregar(signal);
    });

    const consulta = { controlador, promessa, consumidores: 0, concluida: false };
    this.consultas.set(chave, consulta);
    return consulta;
  }

  private guardarResultado(chave: string, valor: T, validoAte = Date.now() + this.validadeMs): void {
    this.resultados.set(chave, { valor, validoAte });
    if (this.resultados.size > this.limite) {
      const maisAntiga = this.resultados.keys().next();
      if (!maisAntiga.done) {
        this.resultados.delete(maisAntiga.value);
      }
    }
  }
}
