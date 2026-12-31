import { useEditorServices, useGlobalServices } from 'src/view/hooks/use-services'

export const useUpload = () => {
  const { uploader } = useGlobalServices()
  const { graphicImporter, session, yDoc } = useEditorServices()

  const handleUploadObject = async () => {
    if (yDoc.readOnly) return
    const fileId = session.sessionId
    await uploader.open({ accept: 'image/*', multiple: false })
    const file = uploader.files[0]
    if (!file || yDoc.readOnly || session.sessionId !== fileId) return

    const ref = await graphicImporter.storeFillImage(file)
    if (!yDoc.readOnly && session.sessionId === fileId) return ref
  }

  return handleUploadObject
}
