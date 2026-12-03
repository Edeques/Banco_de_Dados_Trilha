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

  async consultar(
    chave: string,
    carregar: (signal: AbortSignal) => Promise<T>,
    signal?: AbortSignal
  ): Promise<T> {
    signal?.throwIfAborted();

    const resultado = this.resultados.get(chave);
    if (resultado && Date.now() < resultado.validoAte) {
      return resultado.valor;
    }
    this.resultados.delete(chave);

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
            this.invalidar(chave);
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
      const consultas = [...this.consultas.values()];
      this.consultas.clear();
      consultas.forEach(consulta => consulta.controlador.abort());
      return;
    }

    this.resultados.delete(chave);
    const consulta = this.consultas.get(chave);
    this.consultas.delete(chave);
    consulta?.controlador.abort();
  }

  publicar(chave: string, valor: T): void {
    this.invalidar(chave);
    this.guardarResultado(chave, valor);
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

  private guardarResultado(chave: string, valor: T): void {
    this.resultados.set(chave, { valor, validoAte: Date.now() + this.validadeMs });
    if (this.resultados.size > this.limite) {
      const maisAntiga = this.resultados.keys().next();
      if (!maisAntiga.done) {
        this.resultados.delete(maisAntiga.value);
      }
    }
  }
}
