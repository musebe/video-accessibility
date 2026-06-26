declare module 'cloudinary-video-player/full' {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export function videoPlayer(el: HTMLVideoElement, options: any, onReady?: () => void): any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export default function videoPlayer(el: HTMLVideoElement, options: any, onReady?: () => void): any
}

declare module 'cloudinary-video-player/cld-video-player.min.css' {
  const content: string
  export default content
}
