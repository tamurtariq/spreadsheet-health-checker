import { useState, useCallback } from 'react';
import FileUpload from './FileUpload';
import HealthReport from './HealthReport';
import UpgradeModal from './UpgradeModal';
import { useAuthContext } from '../lib/useAuthContext';
import type { ParsedFile } from '../lib/parser';
import type { HealthReport as HealthReportType } from '../lib/checks/types';

export default function Analyzer() {
  const { limits, scansRemaining, trackScan } = useAuthContext();
  const [report, setReport] = useState<{ parsed: ParsedFile; report: HealthReportType } | null>(null);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);

  const handleAnalyzeComplete = useCallback(async (parsed: ParsedFile, healthReport: HealthReportType) => {
    await trackScan();
    setReport({ parsed, report: healthReport });
  }, [trackScan]);

  const handleNewAnalysis = () => {
    setReport(null);
  };

  // Check if user can scan before showing upload
  const canScan = limits.scansPerMonth === -1 || scansRemaining > 0;

  return (
    <div className="analyzer-container">
      {report ? (
        <HealthReport 
          report={report.report} 
          onNewAnalysis={handleNewAnalysis}
          limits={limits}
        />
      ) : !canScan ? (
        <div className="limit-reached">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <h3>Monthly Scan Limit Reached</h3>
          <p>You've used all {limits.scansPerMonth} scans for this month.</p>
          <p className="reset-info">Resets on the 1st of each month.</p>
          {limits.scansPerMonth !== -1 && (
            <button className="upgrade-btn" onClick={() => setShowUpgradeModal(true)}>
              Upgrade to Pro for Unlimited Scans
            </button>
          )}
        </div>
      ) : (
        <FileUpload
          onAnalyzeComplete={handleAnalyzeComplete}
          maxFileSize={limits.maxFileSizeMB * 1024 * 1024}
        />
      )}

      <UpgradeModal open={showUpgradeModal} onClose={() => setShowUpgradeModal(false)} />
    </div>
  );
}