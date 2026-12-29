import app from '../chatbot-backend/app.js';

export default function handler(req, res) {
  return app(req, res);
}
