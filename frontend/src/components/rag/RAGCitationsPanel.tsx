import React from 'react';
import { BookOpen, AlertCircle, FileText } from 'lucide-react';

export interface RagCitationItem {
  chunkId?: string;
  documentId?: string;
  documentName?: string;
  documentTitle?: string;
  documentType?: string;
  source?: string;
  category?: string;
  pageNumber?: number;
  sectionTitle?: string | null;
  version?: number;
  score?: number;
  excerpt?: string;
  content?: string;
  snippet?: string;
}

export function RAGCitationsPanel({
  citations = [],
  missingInformation = [],
  uncertainty,
  title = 'Knowledge Base Citations & Evidence',
  emptyText = 'No sufficiently relevant knowledge-base SOP citations were attached to this record.',
}: {
  citations?: RagCitationItem[];
  missingInformation?: string[];
  uncertainty?: string;
  title?: string;
  emptyText?: string;
}) {
  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-[#12304A]">
          <BookOpen className="h-4 w-4 text-[#0D9488]" />
          <span>{title}</span>
        </div>
        <span className="rounded-full border border-[#E2E8F0] bg-white px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#64748B]">
          {citations.length} {citations.length === 1 ? 'source' : 'sources'}
        </span>
      </div>

      {citations.length === 0 ? (
        <div className="mt-2 rounded-lg border border-dashed border-[#CBD5E1] bg-white p-3 text-[11px] text-[#64748B]">
          {emptyText}
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {citations.map((cit, idx) => {
            const docName = cit.documentName || cit.documentTitle || 'Knowledge Document';
            const excerpt = cit.excerpt || cit.content || cit.snippet || '';
            return (
              <div
                key={cit.chunkId || `${docName}-${idx}`}
                className="rounded-lg border border-[#E2E8F0] bg-white p-3 transition-colors hover:border-[#0D9488]/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-semibold text-[#12304A]">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                    <span className="line-clamp-1">{docName}</span>
                  </div>
                  {typeof cit.score === 'number' && (
                    <span className="shrink-0 rounded bg-teal-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#0D9488]">
                      {(cit.score * 100).toFixed(0)}% match
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5 text-[10px] text-[#64748B]">
                  {cit.documentType && (
                    <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 font-mono">
                      {cit.documentType}
                    </span>
                  )}
                  {cit.category && (
                    <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5">
                      {cit.category.replace(/_/g, ' ')}
                    </span>
                  )}
                  <span>p.{cit.pageNumber ?? 1}</span>
                  {cit.version ? <span>v{cit.version}</span> : null}
                  {cit.source ? <span>• {cit.source}</span> : null}
                </div>
                {cit.sectionTitle && (
                  <div className="mt-1.5 text-[11px] font-medium text-[#2563EB]">{cit.sectionTitle}</div>
                )}
                {excerpt && (
                  <p className="mt-1.5 line-clamp-3 text-[11px] leading-relaxed text-[#475569]">
                    "{excerpt}"
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {(missingInformation.length > 0 || uncertainty) && (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-800">
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
            <span>Evidence & Uncertainty Notice</span>
          </div>
          {uncertainty && <div className="mt-1">{uncertainty}</div>}
          {missingInformation.length > 0 && (
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {missingInformation.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
