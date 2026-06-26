export interface ChapterThumb {
  time: number
  label: string
  url: string
}

export interface ChapterDef {
  time: number
  label: string
}

export function buildSmartThumb(
  cloudName: string,
  publicId: string,
  startSeconds: number,
  width = 320,
  height = 180,
): string {
  return `https://res.cloudinary.com/${cloudName}/video/upload/so_${startSeconds},w_${width},h_${height},c_fill,g_auto/${publicId}.jpg`
}

export function buildChapterThumbs(
  cloudName: string,
  publicId: string,
  chapters: ChapterDef[],
): ChapterThumb[] {
  return chapters.map((ch) => ({
    time: ch.time,
    label: ch.label,
    url: buildSmartThumb(cloudName, publicId, ch.time),
  }))
}
