import { RecordTable, RecordActions } from 'src/components/shared/RecordTable';
import { displayDate, calendarDay } from 'src/utils/reportPeriod';
import { Workspace, FilterBar, matchesSearch, usePeriod, group } from 'src/components/Workspace';
import { inPeriod, calendarMonth } from 'src/utils/reportPeriod';
import { Box, Button, Dialog, DialogTitle, DialogContent, DialogActions, useTheme } from '@mui/material';
import { useState, useEffect } from 'react';
import { Form, useNotice } from '@components';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { userSchema, UserFormData } from './users.validation';
import { userService } from '../../services/userService';
import { User } from '../../types/user';

const UsersPage = () => {
  const theme = useTheme();
  const notice = useNotice();

  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);

  // User Dialog
  const [openDialog, setOpenDialog] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  // Add User Form
  const addForm = useForm<UserFormData>({
    defaultValues: { username: '', password: '' },
    resolver: yupResolver(userSchema),
  });

  // Edit User Form
  const editForm = useForm<UserFormData>({
    defaultValues: { username: '', password: '' },
    resolver: yupResolver(userSchema),
  });

  const loadUsers = async () => {
    setLoading(true);
    try {
      const data = await userService.getAllUsers();
      setUsers(data);
    } catch (error) {
      console.error('❌ Users loading error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Kullanıcılar yüklenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
      setUsers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddUser = async (values: UserFormData) => {
    try {
      setLoading(true);
      await userService.addUser(values);

      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Kullanıcı başarıyla eklendi',
        buttonTitle: 'Tamam',
      });

      addForm.reset();
      setOpenDialog(false);
      await loadUsers();
    } catch (error) {
      console.error('❌ User add error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Kullanıcı eklenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteUser = async (id: string) => {
    try {
      setLoading(true);
      await userService.deleteUser(id);

      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Kullanıcı silindi',
        buttonTitle: 'Tamam',
      });

      await loadUsers();
    } catch (error) {
      console.error('❌ User delete error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Kullanıcı silinirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleEditUser = (user: User) => {
    setEditingUserId(user.id || null);
    editForm.reset({
      username: user.username,
      password: user.password,
    });
    setOpenDialog(true);
  };

  const handleUpdateUser = async (values: UserFormData) => {
    if (!editingUserId) return;

    try {
      setLoading(true);
      await userService.updateUser(editingUserId, values);

      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Kullanıcı başarıyla güncellendi',
        buttonTitle: 'Tamam',
      });

      setEditingUserId(null);
      editForm.reset();
      setOpenDialog(false);
      await loadUsers();
    } catch (error) {
      console.error('❌ User update error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Kullanıcı güncellenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };
  const [query, setQuery] = useState('');
  const { period } = usePeriod();
  const [role, setRole] = useState('');
  const visibleUsers = users.filter(
    (x) => inPeriod(x.createdAt, period) && (!role || x.role === role) && matchesSearch(query, x.username, x.role),
  );
  return (
    <Box sx={{ p: { xs: 2, sm: 3 } }}>
      <Workspace
        title={import.meta.env.MODE === 'pages-firebase' ? 'İşlem kullanıcıları' : 'Kullanıcılar'}
        label="Kayıt tarihi"
        loading={loading}
        count={visibleUsers.length}
        action={
          <Button variant="contained" onClick={() => setOpenDialog(true)}>
            ＋ Yeni kullanıcı
          </Button>
        }
        filters={
          <FilterBar query={query} setQuery={setQuery} active={Number(!!role)} clear={() => setRole('')}>
            <select aria-label="Rol" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="">Tüm roller</option>
              {[...new Set(users.map((x) => x.role))].map((r) => (
                <option key={r} value={r}>
                  {r === 'admin' ? 'Yönetici' : r}
                </option>
              ))}
            </select>
          </FilterBar>
        }
        series={[
          group('Kullanıcı rolleri', visibleUsers, (x) => (x.role === 'admin' ? 'Yönetici' : x.role)),
          group('Kayıt yılı', visibleUsers, (x) => calendarMonth(x.createdAt).slice(0, 4)),
        ]}
      >
        <RecordTable
          rows={visibleUsers}
          columns={[
            ['Kullanıcı adı', (x) => <b>{x.username}</b>, (x) => x.username],
            ['Rol', (x) => <span className="bom-tag">{x.role === 'admin' ? 'Yönetici' : x.role}</span>, (x) => x.role],
            ['Oluşturulma tarihi', (x) => displayDate(x.createdAt), (x) => calendarDay(x.createdAt)],
          ]}
          actions={(x) => (
            <RecordActions edit={() => handleEditUser(x)} remove={() => x.id && handleDeleteUser(x.id)} />
          )}
        />
        <Dialog
          className="bom-editor"
          open={openDialog}
          onClose={() => {
            setOpenDialog(false);
            setEditingUserId(null);
            addForm.reset();
            editForm.reset();
          }}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle sx={{ fontWeight: 600, color: theme.palette.dark[800] }}>
            {editingUserId ? 'Kullanıcı Güncelle' : 'Yeni Kullanıcı Ekle'}
          </DialogTitle>
          <DialogContent sx={{ pt: 3 }}>
            {import.meta.env.MODE === 'pages-firebase' && (
              <p>
                Bu kayıt kasa ve gider işlemlerindeki kişiyi tanımlar. Giriş hesapları Firebase Authentication üzerinden
                yönetilir.
              </p>
            )}
            <Form
              form={editingUserId ? editForm : addForm}
              schema={userSchema}
              onSubmit={(e) => {
                e.preventDefault();
                if (editingUserId) {
                  editForm.handleSubmit(handleUpdateUser)();
                } else {
                  addForm.handleSubmit(handleAddUser)();
                }
              }}
            />
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button
              onClick={() => {
                setOpenDialog(false);
                setEditingUserId(null);
                addForm.reset();
                editForm.reset();
              }}
              color="inherit"
            >
              İptal
            </Button>
            <Button
              variant="contained"
              onClick={() => {
                if (editingUserId) {
                  editForm.handleSubmit(handleUpdateUser)();
                } else {
                  addForm.handleSubmit(handleAddUser)();
                }
              }}
            >
              {editingUserId ? 'Güncelle' : 'Ekle'}
            </Button>
          </DialogActions>
        </Dialog>
      </Workspace>
    </Box>
  );
};

export default UsersPage;
