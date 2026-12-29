import mongoose from 'mongoose';

const weatherHistorySchema = new mongoose.Schema({
  ownerHash: { type: String, required: true },
  eventId: { type: String, required: true },
  city: { type: String, required: true, maxlength: 80 },
  createdAt: { type: Date, default: Date.now }
});
weatherHistorySchema.index({ ownerHash: 1, eventId: 1 }, { unique: true });
weatherHistorySchema.index({ ownerHash: 1, createdAt: -1 });

export default mongoose.models.WeatherHistory || mongoose.model('WeatherHistory', weatherHistorySchema);
