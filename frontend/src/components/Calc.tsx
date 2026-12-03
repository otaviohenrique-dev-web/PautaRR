import {
  addFractions,
  DEMO_RULES,
  describeDisciplineFormula,
  describeOverallFormula,
  formatTenths,
  fraction,
  fractionToDecimal,
  reviewThresholdTenths,
  ruleTexts,
  type DisciplineAverage,
  type OverallAverage,
} from '@shared/rules';
import { joinList, termLabel } from '../lib/format';
import { Notice } from './ui';

/** Bloco "Critérios ilustrativos da DEMO" exibido junto de toda explicação. */
export function DemoCriteria({ include = ['disciplineAverage', 'rounding', 'review', 'notOfficial'] }: { include?: (keyof ReturnType<typeof ruleTexts>)[] }) {
  const texts = ruleTexts(DEMO_RULES);
  return (
    <div className="criteria" data-testid="demo-criteria">
      <p className="criteria__label">Critérios ilustrativos da DEMO</p>
      <ul>
        {include.map((key) => (
          <li key={key}>{texts[key]}</li>
        ))}
      </ul>
      <p className="criteria__note">Não são regras oficiais da escola: precisam ser confirmadas antes de qualquer uso real.</p>
    </div>
  );
}

export function DisciplineCalc({
  terms,
  average,
  preview = false,
}: {
  terms: (number | null)[];
  average: DisciplineAverage;
  preview?: boolean;
}) {
  const rules = DEMO_RULES;
  const texts = ruleTexts(rules);
  const threshold = formatTenths(reviewThresholdTenths(rules));
  const formula = describeDisciplineFormula(terms, average, rules);
  const filled = terms.filter((t): t is number => t !== null);
  const sum = filled.reduce((a, b) => a + b, 0);

  return (
    <div className="calc">
      <p className="calc__formula" data-testid="calc-formula">
        {formula}
      </p>
      {preview && (
        <Notice tone="info" title="Prévia">
          A nota digitada ainda não foi confirmada pelo servidor. O resultado definitivo aparece depois de salvar.
        </Notice>
      )}

      {average.status === 'pending' ? (
        <>
          <h3 className="calc__heading">Por que está “Pendente”?</h3>
          <p>
            Falta a nota do {joinList(average.missingTerms.map(termLabel))}. A média anual só é calculada quando as notas dos{' '}
            {rules.termCount} bimestres estão lançadas. Nota pendente não é nota baixa: é nota que ainda não foi digitada.
          </p>
        </>
      ) : (
        <>
          <h3 className="calc__heading">Como chegamos a esse número</h3>
          <ol className="calc__steps">
            <li>
              Somamos as notas dos {rules.termCount} bimestres: {filled.map(formatTenths).join(' + ')} = {formatTenths(sum)}.
            </li>
            <li>
              Dividimos por {rules.termCount}, porque todos os bimestres têm o mesmo peso: {formatTenths(sum)} ÷ {rules.termCount} ={' '}
              {average.exactText}.
            </li>
            {average.isRounded && (
              <li>
                Mostramos uma casa decimal: {average.exactText} vira {average.displayText} (quando a casa seguinte é 5 ou mais,
                arredondamos para cima).
              </li>
            )}
          </ol>
          <h3 className="calc__heading">Situação</h3>
          {average.needsReview ? (
            <Notice tone="warning" title="Revisar desempenho">
              <p>
                A média anual {average.displayText} ficou abaixo de {threshold}. Por isso destacamos “Revisar desempenho”: é um
                alerta para acompanhar o aluno com o professor.
              </p>
              <p>Todas as notas foram lançadas — este aviso não é falta de nota. {texts.notOfficial}</p>
            </Notice>
          ) : (
            <p>
              {average.displayText} é igual ou maior que {threshold}: sem aviso de desempenho.
            </p>
          )}
        </>
      )}
      <DemoCriteria include={['disciplineAverage', 'pending', 'rounding', 'review', 'reviewWhyDisplayed', 'notOfficial']} />
    </div>
  );
}

export function OverallCalc({
  parts,
  overall,
}: {
  parts: { name: string; average: DisciplineAverage }[];
  overall: OverallAverage;
}) {
  const averages = parts.map((p) => p.average);
  const formula = describeOverallFormula(averages, overall);
  const pendingNames = parts.filter((p) => p.average.status === 'pending').map((p) => p.name);
  let sumText = '';
  if (overall.status === 'complete') {
    let sum = fraction(0, 1);
    for (const p of averages) if (p.status === 'complete') sum = addFractions(sum, p.exact);
    sumText = fractionToDecimal(sum).text;
  }

  return (
    <div className="calc">
      <p className="calc__formula" data-testid="overall-formula">
        {formula}
      </p>
      <h3 className="calc__heading">Parcelas (média anual de cada disciplina)</h3>
      <ul className="calc__parts">
        {parts.map((p) => (
          <li key={p.name}>
            <span>{p.name}</span>
            <span className="num">
              {p.average.status === 'complete'
                ? p.average.isRounded
                  ? `${p.average.exactText} (exibida ${p.average.displayText})`
                  : p.average.displayText
                : 'Pendente'}
            </span>
          </li>
        ))}
      </ul>
      {overall.status === 'complete' ? (
        <ol className="calc__steps">
          <li>
            Somamos os valores completos das {parts.length} médias: {sumText}.
          </li>
          <li>
            Dividimos por {parts.length}: {sumText} ÷ {parts.length} = {overall.exactText}.
          </li>
          {overall.isRounded && <li>Arredondamos só no final, para uma casa decimal: {overall.displayText}.</li>}
        </ol>
      ) : (
        <p>
          A média geral aparece quando todas as disciplinas estiverem completas. Ainda pendente: {joinList(pendingNames)}.
        </p>
      )}
      <DemoCriteria include={['overall', 'rounding', 'review', 'notOfficial']} />
    </div>
  );
}
