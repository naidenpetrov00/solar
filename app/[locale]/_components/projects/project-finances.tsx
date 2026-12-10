import type { PublicProject } from "@/lib/projects/public";
import { formatCurrencyMinor } from "../../_lib/catalog-format";
import type { SupportedLocale } from "../../_lib/routes";

export type ProjectFinanceLabels = {
  installationCost: string;
  constructionCost: string;
  billBefore: string;
  billAfter: string;
  electricityRevenue: string;
};

function formatRevenuePeriod(locale: SupportedLocale, start: string, end: string) {
  const format = new Intl.DateTimeFormat(locale, { month: "short", year: "numeric", timeZone: "UTC" });
  const from = new Date(`${start}-01T00:00:00Z`);
  if (start === end) return format.format(from);
  return format.formatRange(from, new Date(`${end}-01T00:00:00Z`));
}

export function ProjectFinances({ money, locale, labels }: {
  money: PublicProject["money"];
  locale: SupportedLocale;
  labels: ProjectFinanceLabels;
}) {
  if (money.costCents === null && !(money.kind === "bills" ? money.comparison : money.revenue)) return null;

  const amount = (cents: string) => formatCurrencyMinor(locale, cents, money.currency);
  return (
    <dl className="public-project-finances">
      {money.costCents !== null && (
        <div className="public-project-finance">
          <dt>{money.kind === "bills" ? labels.installationCost : labels.constructionCost}</dt>
          <dd>{amount(money.costCents)}</dd>
        </div>
      )}
      {money.kind === "bills" && money.comparison && (
        <>
          <div className="public-project-finance">
            <dt>{labels.billBefore}</dt>
            <dd>{amount(money.comparison.beforeCents)}</dd>
          </div>
          <div className="public-project-finance">
            <dt>{labels.billAfter}</dt>
            <dd>{amount(money.comparison.afterCents)}</dd>
          </div>
        </>
      )}
      {money.kind === "revenue" && money.revenue && (
        <div className="public-project-finance">
          <dt>{labels.electricityRevenue}</dt>
          <dd>
            {amount(money.revenue.cents)}
            <small>{formatRevenuePeriod(locale, money.revenue.from, money.revenue.to)}</small>
          </dd>
        </div>
      )}
    </dl>
  );
}

