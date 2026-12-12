import { isFirebaseConfigured } from '../lib/firebase'
import { dataMode } from './db'

/**
 * Image upload.
 *
 * Firebase mode → Firebase Storage at `uploads/{folder}/{uid}/{file}` and the
 * download URL is saved in Firestore. Storage rules (firebase/storage.rules)
 * restrict writes to the owner's own folder, enforce an image content type and
 * cap the size at 5 MB.
 *
 * Demo mode → the file is downscaled in the browser and stored as a data URL so
 * the upload UI is genuinely exercised. Demo images live in the browser only.
 */

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024

export class UploadError extends Error {}

export function validateImage(file: File): void {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new UploadError('Please choose a JPG, PNG or WebP image.')
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new UploadError(`That image is ${(file.size / 1024 / 1024).toFixed(1)} MB. The limit is 5 MB.`)
  }
}

async function compressToDataUrl(file: File, maxSize = 900): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new UploadError('Could not read that image file.'))
    reader.readAsDataURL(file)
  })

  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image()
    element.onload = () => resolve(element)
    element.onerror = () => reject(new UploadError('That image could not be opened.'))
    element.src = dataUrl
  })

  const scale = Math.min(1, maxSize / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  const context = canvas.getContext('2d')
  if (!context) return dataUrl
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.72)
}

export async function uploadImage(file: File, folder: string, ownerUid: string): Promise<string> {
  validateImage(file)

  if (!isFirebaseConfigured || dataMode === 'demo') {
    return compressToDataUrl(file)
  }

  const { storage } = await import('../lib/firebase')
  const { ref, uploadBytes, getDownloadURL } = await import('firebase/storage')
  if (!storage) throw new UploadError('Firebase Storage is not initialised — check your config.')

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60)
  const path = `uploads/${folder}/${ownerUid}/${Date.now()}_${safeName}`
  const result = await uploadBytes(ref(storage, path), file, { contentType: file.type })
  return getDownloadURL(result.ref)
}

export async function uploadImages(
  files: FileList | File[],
  folder: string,
  ownerUid: string,
): Promise<string[]> {
  const list = Array.from(files)
  const urls: string[] = []
  for (const file of list) {
    urls.push(await uploadImage(file, folder, ownerUid))
  }
  return urls
}
