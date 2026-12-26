import Modal from './Modal.jsx'
import Logo from './Logo.jsx'

export default function LogoutModal({ onConfirm, onClose }) {
  return (
    <Modal title="Se déconnecter ?" submitLabel="Se déconnecter" onClose={onClose} onSubmit={onConfirm}>
      <div style={{ textAlign: 'center' }}>
        <Logo w={96} h={74} />
        <p><b>MPiarakandro Concept</b></p>
        <p className="mu">Voulez-vous vraiment quitter votre compte ?</p>
      </div>
    </Modal>
  )
}