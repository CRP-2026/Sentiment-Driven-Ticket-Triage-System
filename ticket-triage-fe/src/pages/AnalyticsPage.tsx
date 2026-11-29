import React from "react";
import { useAspects, useAspectsStats, useStatsOverview } from "../api/hooks";
import {
  buildAspectSentimentMatrix,
  getAspectDisplayName,
} from "../lib/ticketHelpers";

type DistributionEntry = {
  name: string;
  value: number;
  tone: "negative" | "neutral" | "positive" | "critical" | "medium" | "low";
};

export const percentageFromCounts = (
  count: number,
  counts: readonly number[],
  chartRatio?: number,
): number => {
  const total = counts.reduce((sum, value) => sum + value, 0);
  const ratio = chartRatio ?? (total > 0 ? count / total : 0);
  return Math.round(ratio * 100);
};

const DistributionPanel: React.FC<{
  title: string;
  entries: DistributionEntry[];
}> = ({ title, entries }) => {
  const total = entries.reduce((sum, entry) => sum + entry.value, 0);

  return (
    <section className="analytics-report-panel analytics-distribution-panel" aria-label={title}>
      <div className="analytics-panel-heading">
        <h2>{title}</h2>
        <span>{total} ticket</span>
      </div>
      {total > 0 ? (
        <ul className="analytics-distribution-list">
          {entries.map((entry) => {
            const share = percentageFromCounts(entry.value, [total]);
            return (
              <li className="analytics-distribution-row" key={entry.name}>
                <div className="analytics-distribution-meta">
                  <span className={`analytics-tone-dot is-${entry.tone}`} aria-hidden="true" />
                  <span className="analytics-distribution-name">{entry.name}</span>
                  <strong>{entry.value}</strong>
                  <span className="analytics-distribution-share">{share}%</span>
                </div>
                <div
                  className="analytics-distribution-track"
                  role="img"
                  aria-label={`${entry.name}: ${entry.value} ticket, ${share}%`}
                >
                  <span className={`analytics-distribution-fill is-${entry.tone}`} style={{ width: `${share}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="analytics-report-empty">Chưa có dữ liệu phân bố.</p>
      )}
    </section>
  );
};

export const AnalyticsPage: React.FC = () => {
  const { data: stats, isLoading: isStatsLoading } = useStatsOverview();
  const { data: aspectStats, isLoading: isAspectsLoading } = useAspectsStats();
  const { data: aspectsMeta, isLoading: isMetaLoading } = useAspects();

  if (isStatsLoading || isAspectsLoading || isMetaLoading) {
    return (
      <div className="analytics-page inbox-page p-4 sm:p-5 lg:p-6">
        <div className="analytics-report-loading" role="status">
          <span className="analytics-loading-indicator" aria-hidden="true" />
          Đang tải số liệu phân tích...
        </div>
      </div>
    );
  }

  const totalTickets = stats?.total_tickets ?? 0;
  const criticalCount = stats?.priority_counts?.CRITICAL ?? 0;
  const mediumCount = stats?.priority_counts?.MEDIUM ?? 0;
  const lowCount = stats?.priority_counts?.LOW ?? 0;

  const sentimentEntries: DistributionEntry[] = [
    { name: "Tiêu cực", value: stats?.sentiment_counts?.negative ?? 0, tone: "negative" },
    { name: "Trung tính", value: stats?.sentiment_counts?.neutral ?? 0, tone: "neutral" },
    { name: "Tích cực", value: stats?.sentiment_counts?.positive ?? 0, tone: "positive" },
  ];
  const priorityEntries: DistributionEntry[] = [
    { name: "Nghiêm trọng", value: criticalCount, tone: "critical" },
    { name: "Trung bình", value: mediumCount, tone: "medium" },
    { name: "Thấp", value: lowCount, tone: "low" },
  ];

  const aspectDistribution = Object.entries(stats?.aspect_counts ?? {})
    .map(([aspectId, count]) => ({
      aspect: getAspectDisplayName(aspectId, aspectsMeta),
      count,
    }))
    .sort((a, b) => b.count - a.count);
  const aspectMatrix = buildAspectSentimentMatrix(aspectStats, aspectsMeta);

  return (
    <main className="analytics-page inbox-page space-y-5 p-4 pb-8 sm:space-y-6 sm:p-5 lg:p-6">
      <header className="analytics-header border-b border-slate-200 pb-5">
        <h1>Phân tích thống kê</h1>
        <p>Phân bố cảm xúc, mức ưu tiên và chủ đề được nhắc đến trong phản hồi.</p>
      </header>

      <section className="analytics-report-panel analytics-overview" aria-label="Tổng quan ticket">
        <div className="analytics-overview-item">
          <span>Tổng số ticket</span>
          <strong>{totalTickets}</strong>
        </div>
        <div className="analytics-overview-item is-critical">
          <span>Ưu tiên nghiêm trọng</span>
          <strong>{criticalCount}</strong>
        </div>
        <div className="analytics-overview-item is-medium">
          <span>Ưu tiên trung bình</span>
          <strong>{mediumCount}</strong>
        </div>
        <div className="analytics-overview-item is-low">
          <span>Ưu tiên thấp</span>
          <strong>{lowCount}</strong>
        </div>
      </section>

      <div className="analytics-distribution-grid">
        <DistributionPanel title="Cảm xúc tổng thể" entries={sentimentEntries} />
        <DistributionPanel title="Mức độ ưu tiên" entries={priorityEntries} />
      </div>

      <section className="analytics-report-panel analytics-aspects-panel">
        <div className="analytics-panel-heading analytics-aspects-heading">
          <div>
            <h2>Khía cạnh trong phản hồi</h2>
            <p>Mỗi ticket có thể đề cập đến nhiều khía cạnh.</p>
          </div>
          <span>{aspectDistribution.length} khía cạnh</span>
        </div>

        {aspectDistribution.length > 0 ? (
          <div className="analytics-table-scroll">
            <table className="analytics-aspect-table">
              <thead>
                <tr>
                  <th scope="col">Khía cạnh</th>
                  <th scope="col">Phân bố cảm xúc</th>
                  <th scope="col" className="analytics-numeric-cell">Tiêu cực</th>
                  <th scope="col" className="analytics-numeric-cell">Lượt nhắc</th>
                </tr>
              </thead>
              <tbody>
                {aspectDistribution.map((aspect) => {
                  const row = aspectMatrix.find((item) => item.aspectName === aspect.aspect);
                  const negative = row?.negative ?? 0;
                  const neutral = row?.neutral ?? 0;
                  const positive = row?.positive ?? 0;
                  const sentimentTotal = negative + neutral + positive;
                  const negativeShare = percentageFromCounts(negative, [sentimentTotal]);

                  return (
                    <tr key={aspect.aspect}>
                      <th scope="row" title={aspect.aspect}>{aspect.aspect}</th>
                      <td>
                        <div
                          className="analytics-aspect-bar"
                          role="img"
                          aria-label={`${aspect.aspect}: ${negative} tiêu cực, ${neutral} trung tính, ${positive} tích cực`}
                        >
                          <span className="is-negative" style={{ width: `${percentageFromCounts(negative, [sentimentTotal])}%` }} />
                          <span className="is-neutral" style={{ width: `${percentageFromCounts(neutral, [sentimentTotal])}%` }} />
                          <span className="is-positive" style={{ width: `${percentageFromCounts(positive, [sentimentTotal])}%` }} />
                        </div>
                      </td>
                      <td className="analytics-numeric-cell">{sentimentTotal > 0 ? `${negativeShare}%` : "—"}</td>
                      <td className="analytics-numeric-cell">{aspect.count}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="analytics-report-empty">Chưa có dữ liệu khía cạnh.</p>
        )}

        <div className="analytics-report-legend" aria-label="Chú giải cảm xúc">
          <span className="is-negative">Tiêu cực</span>
          <span className="is-neutral">Trung tính</span>
          <span className="is-positive">Tích cực</span>
        </div>
      </section>
    </main>
  );
};
