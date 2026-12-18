export type DealerAmendmentSnapshot = {
  createdAtLabel: string;
  beforePms: number;
  afterPms: number;
  beforeAgo: number;
  afterAgo: number;
  beforeValue: string | null;
  afterValue: string | null;
  pfiNumber: string | null;
  pfiRevision: number | null;
};

function litres(n: number) {
  return `${n.toLocaleString()} L`;
}

/** Compact amendment history on the revised PFI row. Not a page-level banner. */
export function AmendmentNotice({ amendment }: { amendment: DealerAmendmentSnapshot }) {
  return (
    <details className="ot__amend-inline">
      <summary>Amendment details</summary>
      <dl className="ot__amend-detail">
        <div>
          <dt>Last amended</dt>
          <dd>{amendment.createdAtLabel}</dd>
        </div>
        <div>
          <dt>PMS</dt>
          <dd>
            {litres(amendment.beforePms)} → {litres(amendment.afterPms)}
          </dd>
        </div>
        <div>
          <dt>AGO</dt>
          <dd>
            {litres(amendment.beforeAgo)} → {litres(amendment.afterAgo)}
          </dd>
        </div>
        <div>
          <dt>Order value</dt>
          <dd>
            {amendment.beforeValue ? `KES ${amendment.beforeValue}` : "—"} →{" "}
            {amendment.afterValue ? `KES ${amendment.afterValue}` : "—"}
          </dd>
        </div>
        {amendment.pfiNumber ? (
          <div>
            <dt>Revised PFI</dt>
            <dd>
              {amendment.pfiNumber}
              {amendment.pfiRevision != null ? ` · rev ${amendment.pfiRevision}` : ""}
            </dd>
          </div>
        ) : null}
      </dl>
    </details>
  );
}
