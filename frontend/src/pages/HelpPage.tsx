import { Link, useNavigate } from 'react-router';
import { BookOpen } from 'lucide-react';
import { useAuth } from '../app/auth';
import { ThemeSelect } from '../app/Layout';
import { DemoCriteria } from '../components/Calc';
import { ResetDemoButton } from '../components/DemoActions';
import { useGuide } from '../components/guide';
import { PageHeader } from '../components/ui';
import { useDocumentTitle } from '../lib/hooks';

export function HelpPage() {
  useDocumentTitle('Ajuda');
  const guide = useGuide();
  const navigate = useNavigate();
  const { config } = useAuth();
  const idle = config?.sessionIdleMinutes ?? 60;

  return (
    <>
      <PageHeader title="Ajuda" subtitle="Instruções curtas para usar a demonstração sozinho, em poucos minutos." />

      <section className="section card help-guide" aria-labelledby="ajuda-guia">
        <h2 id="ajuda-guia" className="section-title">
          Guia rápido em 3 passos
        </h2>
        <ol className="steps">
          <li>
            <strong>Encontre o que falta.</strong> Na tela Início, o quadro “Onde agir agora” mostra a turma, a disciplina e o bimestre com
            notas em branco.
          </li>
          <li>
            <strong>Lance e confira.</strong> Digite a nota e pressione Enter. Use “Como foi calculada?” para ver a conta da média.
          </li>
          <li>
            <strong>Feche e imprima.</strong> Em Fechamento, leia os avisos, marque a ciência, simule o fechamento e abra o relatório.
          </li>
        </ol>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => {
            guide.show();
            navigate('/inicio');
          }}
        >
          <BookOpen aria-hidden="true" size={18} /> Mostrar o guia na tela inicial
        </button>
      </section>

      <div className="help-grid">
        <section className="card help-item" aria-labelledby="ajuda-lancar">
          <h2 id="ajuda-lancar">Lançar notas</h2>
          <p>
            Em <Link to="/lancar-notas">Lançar notas</Link>, escolha nesta ordem: Ano, Turma, Disciplina e Bimestre. Só a coluna do bimestre
            escolhido pode ser editada — ela tem o título “editável” e um contorno azul.
          </p>
          <p>
            Digite de 0 a 10, com vírgula ou ponto (7,5 ou 7.5). Pressione <kbd>Enter</kbd> ou saia do campo para salvar. Aparece “Salvando…” e
            depois “Salvo às 14h32”. Campo vazio significa nota ainda não lançada; zero é uma nota válida.
          </p>
        </section>

        <section className="card help-item" aria-labelledby="ajuda-corrigir">
          <h2 id="ajuda-corrigir">Corrigir uma nota</h2>
          <p>
            Clique no campo, digite o valor certo e pressione <kbd>Enter</kbd>. O valor anterior aparece logo abaixo (“Antes: 7,0”) e fica no
            histórico da sessão. Para voltar atrás, use “Desfazer última alteração”.
          </p>
          <p>
            Se aparecer “Não foi possível salvar”, a nota digitada continua no campo: use “Tentar novamente”. Nada é mostrado como salvo antes da
            confirmação do servidor.
          </p>
        </section>

        <section className="card help-item" aria-labelledby="ajuda-medias">
          <h2 id="ajuda-medias">Conferir as médias</h2>
          <p>
            Em cada aluno, “Como foi calculada?” mostra a conta completa, por exemplo (6,0 + 7,0 + 8,0 + 9,0) ÷ 4 = 7,5. “Pendente” quer dizer
            que falta nota; “Revisar desempenho” quer dizer que todas as notas foram lançadas, mas a média ficou abaixo de 6,0.
          </p>
          <p>
            Em <Link to="/fechamento">Fechamento</Link>, você vê as médias de todas as disciplinas, a média geral e o boletim de cada aluno
            (clique no nome).
          </p>
        </section>

        <section className="card help-item" aria-labelledby="ajuda-fechar">
          <h2 id="ajuda-fechar">Simular o fechamento e imprimir</h2>
          <p>
            O fechamento só é liberado com todas as notas dos quatro bimestres. Leia os casos de desempenho, marque a ciência e clique em
            “Simular fechamento do ano”. A turma fica bloqueada para edição até você usar “Reabrir simulação”.
          </p>
          <p>Nos relatórios, use “Imprimir / Salvar em PDF” e escolha “Salvar como PDF” na janela do navegador.</p>
        </section>

        <section className="card help-item" aria-labelledby="ajuda-reiniciar">
          <h2 id="ajuda-reiniciar">Reiniciar a demonstração</h2>
          <p>
            Volta todas as notas, o histórico e os fechamentos <strong>da sua sessão</strong> ao exemplo inicial. Outras pessoas não são afetadas.
          </p>
          <ResetDemoButton onDone={() => navigate('/inicio', { state: { flash: 'Demonstração reiniciada: os dados de exemplo foram restaurados.' } })} />
        </section>

        <section className="card help-item" aria-labelledby="ajuda-preferencias">
          <h2 id="ajuda-preferencias">Tema e teclado</h2>
          <ThemeSelect id="tema-ajuda" />
          <ul className="plain-list">
            <li>
              <kbd>Enter</kbd>: salva e vai para o próximo aluno.
            </li>
            <li>
              <kbd>Tab</kbd>: avança para o próximo item (também salva).
            </li>
            <li>
              <kbd>Shift</kbd>+<kbd>Enter</kbd> ou <kbd>↑</kbd>/<kbd>↓</kbd>: muda de aluno.
            </li>
            <li>
              <kbd>Esc</kbd>: desfaz o que foi digitado e ainda não foi salvo.
            </li>
          </ul>
        </section>
      </div>

      <section className="section card" aria-labelledby="ajuda-limites">
        <h2 id="ajuda-limites" className="section-title">
          Limites desta demonstração
        </h2>
        <ul className="plain-list">
          <li>Todos os dados são fictícios: turmas, cursos, disciplinas, professores e alunos são exemplos ilustrativos.</li>
          <li>
            Cada pessoa que entra recebe uma cópia própria dos dados, guardada só na memória do servidor. Sair, ficar {idle} minutos sem usar
            ou o serviço reiniciar restaura os dados de exemplo.
          </li>
          <li>
            Os critérios de cálculo são ilustrativos. Não há decisão oficial de aprovação, reprovação, frequência ou recuperação, e nada é
            enviado a sistemas da escola.
          </li>
          <li>Não há cadastro, recuperação de senha, perfis individuais nem atendimento ou suporte nesta demonstração.</li>
          <li>Não digite dados reais de alunos.</li>
        </ul>
      </section>

      <DemoCriteria include={['grades', 'disciplineAverage', 'pending', 'overall', 'rounding', 'review', 'reviewWhyDisplayed', 'notOfficial']} />
    </>
  );
}

export function NotFoundPage() {
  useDocumentTitle('Página não encontrada');
  return (
    <>
      <PageHeader title="Página não encontrada" subtitle="O endereço pode ter sido digitado errado." />
      <Link className="btn btn--primary" to="/inicio">
        Voltar ao início
      </Link>
    </>
  );
}
