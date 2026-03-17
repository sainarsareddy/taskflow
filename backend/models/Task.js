const mongoose = require('mongoose');

const taskSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, default: '', maxlength: 2000 },
  board: { type: mongoose.Schema.Types.ObjectId, ref: 'Board', required: true },
  column: { type: String, required: true },
  order: { type: Number, default: 0 },
  priority: { type: String, enum: ['low', 'medium', 'high', 'critical'], default: 'medium' },
  assignee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  dueDate: { type: Date, default: null },
  tags: [{ type: String, trim: true, maxlength: 30 }],
  checklist: [{
    text: { type: String, required: true },
    done: { type: Boolean, default: false }
  }],
  attachments: [{ name: String, url: String }],
  isArchived: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

taskSchema.pre('save', function (next) {
  this.updatedAt = new Date();
  next();
});

taskSchema.index({ board: 1, column: 1, order: 1 });

module.exports = mongoose.model('Task', taskSchema);
