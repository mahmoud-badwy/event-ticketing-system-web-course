import mongoose from 'mongoose';
export const ref = (model, options = {}) => ({ type: mongoose.Schema.Types.ObjectId, ref: model, required: true, immutable: true, ...options });
export const integer = (min = 0, options = {}) => ({ type: Number, required: true, min, validate: { validator: Number.isSafeInteger, message: 'Must be a safe integer' }, ...options });
export const text = (maxlength, options = {}) => ({ type: String, required: true, trim: true, maxlength, ...options });
export const options = collection => ({ timestamps: true, collection });
