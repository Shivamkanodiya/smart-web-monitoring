import { useState, useCallback } from 'react';
import { Plus } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import { Header }         from '../components/layout/Header';
import { WebsiteTable }   from '../components/websites/WebsiteTable';
import { WebsiteForm }    from '../components/websites/WebsiteForm';
import { ConfirmDialog }  from '../components/ui/ConfirmDialog';
import { ErrorState }     from '../components/ui/ErrorState';
import { useToast }       from '../components/ui/ToastContext';
import { useFetch }       from '../hooks/useFetch';
import { usePoll }        from '../hooks/usePoll';
import { websitesApi }    from '../services/websitesApi';

export default function Websites() {
  const { onMenuClick } = useOutletContext();
  const toast = useToast();

  const [showForm,     setShowForm]     = useState(false);
  const [editTarget,   setEditTarget]   = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [saving,       setSaving]       = useState(false);
  const [deleting,     setDeleting]     = useState(false);
  const [serverErr,    setServerErr]    = useState('');

  const { data, loading, error, refetch } = useFetch(
    useCallback(() => websitesApi.list(), []),
    []
  );
  usePoll(refetch);

  const websites = data || [];

  async function handleSave(fields) {
    setSaving(true);
    setServerErr('');
    try {
      if (editTarget) {
        await websitesApi.update(editTarget.id, fields);
        toast.success('Website updated');
      } else {
        await websitesApi.create(fields);
        toast.success('Website added');
      }
      setShowForm(false);
      setEditTarget(null);
      await refetch();
    } catch (err) {
      setServerErr(err?.response?.data?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await websitesApi.remove(deleteTarget.id);
      toast.success(`${deleteTarget.name} deleted`);
      setDeleteTarget(null);
      await refetch();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Delete failed');
    } finally {
      setDeleting(false);
    }
  }

  async function handleTogglePause(w) {
    const newPaused = !w.is_paused;
    try {
      await websitesApi.pause(w.id, newPaused);
      toast.success(newPaused ? `${w.name} paused` : `${w.name} resumed`);
      await refetch();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not update pause state');
    }
  }

  function openAdd()  { setEditTarget(null); setServerErr(''); setShowForm(true); }
  function openEdit(w){ setEditTarget(w); setServerErr(''); setShowForm(true); }

  return (
    <>
      <Header
        title="Monitored Websites"
        subtitle={`${websites.length} website${websites.length !== 1 ? 's' : ''} monitored`}
        onMenuClick={onMenuClick}
        actions={
          <button className="btn btn-primary" onClick={openAdd}>
            <Plus size={16} />
            <span>Add Website</span>
          </button>
        }
      />

      <div className="app-content">
        {error && <ErrorState message={error} onRetry={refetch} />}

        <div className="card" style={{ overflow: 'hidden' }}>
          <WebsiteTable
            websites={websites}
            loading={loading}
            onEdit={openEdit}
            onDelete={setDeleteTarget}
            onTogglePause={handleTogglePause}
          />
        </div>
      </div>

      {showForm && (
        <WebsiteForm
          initial={editTarget}
          onSave={handleSave}
          onClose={() => { setShowForm(false); setEditTarget(null); }}
          loading={saving}
          serverError={serverErr}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Delete Website"
          message={`Delete "${deleteTarget.name}"? All check history and incidents will be permanently removed.`}
          onConfirm={handleDelete}
          onClose={() => setDeleteTarget(null)}
          loading={deleting}
        />
      )}
    </>
  );
}
