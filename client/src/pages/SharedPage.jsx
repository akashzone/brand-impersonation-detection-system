import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { Notice } from '../components/Notice';
import { ReportView } from '../components/ReportView';
import { api, errorText, saveFile } from '../lib/api';

export function SharedPage() {
  const token = useLocation().hash.slice(1);
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api
      .getShared(token)
      .then(setReport)
      .catch((problem) => setError(errorText(problem)));
  }, [token]);

  if (error) return <Notice>{error}</Notice>;
  if (!report) return <p role="status">Loading the report</p>;
  return (
    <ReportView
      report={report}
      loadScreenshot={(picture) => api.getSharedScreenshot(token, picture)}
    >
      <button
        type="button"
        className="button"
        onClick={() =>
          api
            .getSharedPdf(token)
            .then((pdf) => saveFile(pdf, 'report.pdf'))
            .catch((problem) => setError(errorText(problem)))
        }
      >
        Download PDF
      </button>
    </ReportView>
  );
}
