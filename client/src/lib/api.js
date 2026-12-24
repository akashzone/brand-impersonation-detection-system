import axios from 'axios';

const http = axios.create({ baseURL: '/api', timeout: 30_000 });

// A sentence that can be shown to the visitor.
export function errorText(error) {
  return (
    error.response?.data?.error?.message ??
    'The server cannot be reached right now. Please try again in a moment.'
  );
}

const data = (promise) => promise.then((response) => response.data);
const picture = { responseType: 'blob' };

export const api = {
  submitMessage: (message, senderEmail) =>
    data(http.post('/analysis', { message, ...(senderEmail && { senderEmail }) })),
  submitScreenshot: (file, senderEmail) => {
    const form = new FormData();
    form.append('screenshot', file);
    form.append('senderEmail', senderEmail);
    return data(http.post('/analysis/screenshot', form));
  },
  getStatus: (id, signal) => data(http.get(`/analysis/${id}`, { signal })),

  getReport: (id) => data(http.get(`/reports/${id}`)),
  getScreenshot: (id, screenshot) =>
    data(http.get(`/reports/${id}/screenshots/${screenshot}`, picture)),
  getPdf: (id) => data(http.get(`/reports/${id}/pdf`, picture)),
  deleteReport: (id) => http.delete(`/reports/${id}`),
  createShareLink: (id, days) => data(http.post(`/reports/${id}/share-links`, { days })),
  revokeShareLinks: (id) => http.delete(`/reports/${id}/share-links`),

  getShared: (token) => data(http.post('/shared', { token })),
  getSharedScreenshot: (token, screenshotId) =>
    data(http.post('/shared/screenshot', { token, screenshotId }, picture)),
  getSharedPdf: (token) => data(http.post('/shared/pdf', { token }, picture)),

  searchCommunity: (entity) => data(http.post('/community/search', entity)),
  reportEntity: (report) => http.post('/community/reports', report),
  requestCorrection: (correction) => http.post('/community/corrections', correction),

  signIn: (username, password) => data(http.post('/moderation/sign-in', { username, password })),
  signOut: () => http.post('/moderation/sign-out'),
  getModerator: () => data(http.get('/moderation/me')),
  listReports: (status, page) =>
    data(http.get('/moderation/reports', { params: { status, page } })),
  getCommunityReport: (id) => data(http.get(`/moderation/reports/${id}`)),
  decide: (id, decision) => data(http.post(`/moderation/reports/${id}/decisions`, decision)),
  listCorrections: () => data(http.get('/moderation/corrections')),
  resolveCorrection: (id, resolution) =>
    http.post(`/moderation/corrections/${id}/resolve`, { resolution }),
};

// Saves a file that the API sent.
export function saveFile(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
