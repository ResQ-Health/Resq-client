import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { redirectToSignIn } from '../config/logoutRedirect';
import { LoadingSpinner } from './LoadingSpinner';

export function SignInEntry() {
    const navigate = useNavigate();

    useEffect(() => {
        redirectToSignIn(navigate);
    }, [navigate]);

    return <LoadingSpinner />;
}
