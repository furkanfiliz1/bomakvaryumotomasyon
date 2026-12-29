import { Form, LoadingButton, fields, useNotice } from '@components';
import { yupResolver } from '@hookform/resolvers/yup';
import { useAppDispatch } from '@hooks';
import { Box, Button, Typography, useTheme } from '@mui/material';
import { authRedux } from '@store';
import yup from '@validation';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { useState } from 'react';

const initialValues = {
  UserName: '',
  Password: '',
};

export default function Login() {
  const notice = useNotice();
  const theme = useTheme();

  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [isLoading, setIsLoading] = useState(false);

  const cloud = import.meta.env.MODE === 'pages-firebase';
  const schema = yup.object({
    UserName: fields.text.required('Bu alan zorunludur').label(cloud ? 'E-posta' : 'Kullanıcı Adı'),
    Password: fields.password.required('Bu alan zorunludur').label('Şifre'),
  });

  const form = useForm({
    defaultValues: initialValues,
    resolver: yupResolver(schema),
  });

  const onSubmit = async (values: { UserName: string; Password: string }) => {
    setIsLoading(true);
    try {
      if (import.meta.env.MODE === 'pages-firebase') {
        const { signInTest } = await import('../../../preview/testAuth');
        await signInTest(values.UserName, values.Password);
        return; // Firebase auth observer owns Redux and navigation.
      }
      // Firebase'den kullanıcı kontrolü
      const { userService } = await import('../../../services/userService');
      const user = await userService.validateUser(values.UserName, values.Password);

      if (user) {
        // Rastgele token oluştur
        const token = `token_${Math.random().toString(36).substr(2, 9)}_${Date.now()}`;

        // Redux store'a login işlemi yap
        dispatch(
          authRedux.login({
            token,
            user: {
              userName: user.username,
              email: `${user.username}@example.com`,
            },
          }),
        );

        notice({
          variant: 'success',
          title: 'Başarılı',
          message: `Hoşgeldiniz ${user.username}!`,
          buttonTitle: 'Tamam',
        });
        navigate('/dashboard');
      } else {
        notice({
          variant: 'error',
          title: 'Başarısız',
          message: 'Kullanıcı adı veya şifre yanlış',
          buttonTitle: 'Tamam',
        });
      }
    } catch (error) {
      console.error('Login error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: cloud ? 'Test e-postası veya şifresi doğrulanamadı.' : 'Giriş işlemi sırasında hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (import.meta.env.MODE === 'pages') {
    return (
      <>
        <img
          src={import.meta.env.BASE_URL + 'assets/logos/bom.webp'}
          alt="Bom Akvaryum"
          width={72}
          height={72}
          style={{ borderRadius: 16 }}
        />
        <Typography variant="h2" component="h1" mt={2}>
          Bom Akvaryum · Test
        </Typography>
        <Typography color="text.secondary" mb={3}>
          Canlı Firebase bağlantısı yoktur. Test kayıtları yalnızca bu tarayıcıda saklanır. Gerçek müşteri veya şifre
          bilgisi girmeyin.
        </Typography>
        <Button
          fullWidth
          variant="contained"
          onClick={() => {
            dispatch(authRedux.login({ token: 'local-preview', user: { userName: 'Test' } }));
            navigate('/home');
          }}
        >
          Test ortamına gir
        </Button>
      </>
    );
  }
  return (
    <>
      <img
        src={import.meta.env.BASE_URL + 'assets/logos/bom.webp'}
        alt="Bom Akvaryum"
        width={72}
        height={72}
        style={{ borderRadius: 16 }}
      />
      <Typography variant="h2" component="h1" color={theme.palette.dark[800]} mt={2} fontWeight={800}>
        {cloud ? 'Bom Akvaryum · Test' : 'Bom Akvaryum'}
      </Typography>
      <Typography color="text.secondary" variant="body2" mb={3}>
        {cloud ? 'Ortak test Firebase ortamı. Canlı veriler kullanılmaz.' : 'Yönetim paneline giriş yapın'}
      </Typography>
      <Box width="100%">
        <Form onSubmit={form.handleSubmit(onSubmit)} form={form} schema={schema}>
          <LoadingButton
            id="LOGIN"
            fullWidth
            size="large"
            type="submit"
            sx={{ mt: 2, borderRadius: '9px', textTransform: 'none', boxShadow: 'none' }}
            variant="contained"
            loading={isLoading}
          >
            Giriş yap
          </LoadingButton>
        </Form>
      </Box>
    </>
  );
}
