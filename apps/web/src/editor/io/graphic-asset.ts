type GraphicFile = { type: string; name?: string }

export class GraphicAsset {
  static isSvgFile(file: GraphicFile) {
    return (
      file.type === 'image/svg+xml' || !!file.name?.toLowerCase().endsWith('.svg')
    )
  }

  static isImageFile(file: GraphicFile) {
    return file.type.startsWith('image/') || GraphicAsset.isSvgFile(file)
  }

  static fitImportScale(width: number, height: number) {
    const longest = Math.max(width, height)
    return longest > 640 ? 480 / longest : 1
  }

  static extractClipboardFiles(clipboard: DataTransfer | null) {
    const images = Array.from(clipboard?.files ?? []).filter(
      GraphicAsset.isImageFile,
    )
    if (!images.length) {
      for (const entry of Array.from(clipboard?.items ?? [])) {
        const file = entry.kind === 'file' && entry.getAsFile()
        if (file && GraphicAsset.isImageFile(file)) images.push(file)
      }
    }

    const vectors = images.filter(GraphicAsset.isSvgFile)
    return vectors.length ? vectors : images
  }
}
