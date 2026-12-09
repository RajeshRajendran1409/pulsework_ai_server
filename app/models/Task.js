const mongoose = require('mongoose');
const {
  TASK_STATUSES,
  TASK_PRIORITIES,
  MIN_TITLE_LENGTH,
  MAX_TITLE_LENGTH,
  ALLOWED_MIME_TYPES,
} = require('../config/constants');

const attachmentSchema = new mongoose.Schema(
  {
    originalName: {
      type: String,
      required: true,
      trim: true,
    },
    filename: {
      type: String,
      required: true,
    },
    mimeType: {
      type: String,
      required: true,
      enum: ALLOWED_MIME_TYPES,
    },
    size: {
      type: Number,
      required: true,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title must be 3-120 characters'],
      trim: true,
      minlength: [MIN_TITLE_LENGTH, 'Title must be 3-120 characters'],
      maxlength: [MAX_TITLE_LENGTH, 'Title must be 3-120 characters'],
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    status: {
      type: String,
      enum: TASK_STATUSES,
      default: 'To do',
    },
    priority: {
      type: String,
      enum: TASK_PRIORITIES,
      default: 'Medium',
    },
    dueDate: {
      type: Date,
      default: null,
    },
    attachments: {
      type: [attachmentSchema],
      default: [],
    },
    aiSummary: {
      type: String,
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

module.exports = mongoose.model('Task', taskSchema);
