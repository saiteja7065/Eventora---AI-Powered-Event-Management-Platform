'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Mail, Lock, User, Github, Chrome } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';

export default function RegisterPage() {
    const router = useRouter();
    const { signUp, signInWithOAuth, user, loading } = useAuth();
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        password: '',
        confirmPassword: '',
    });
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');

    // Redirect if already authenticated
    useEffect(() => {
        if (!loading && user) {
            router.push('/dashboard');
        }
    }, [user, loading, router]);

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (formData.password !== formData.confirmPassword) {
            setError('Passwords do not match!');
            return;
        }

        if (formData.password.length < 8) {
            setError('Password must be at least 8 characters');
            return;
        }

        setIsLoading(true);

        try {
            const { error: authError } = await signUp(formData.email, formData.password, formData.name);

            if (authError) {
                setError(authError.message);
                setIsLoading(false);
            } else {
                // New users set their interests and location first
                router.push('/onboarding');
            }
        } catch (err: any) {
            setError(err.message || 'An unexpected error occurred');
            setIsLoading(false);
        }
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData(prev => ({
            ...prev,
            [e.target.name]: e.target.value
        }));
    };

    const handleOAuthLogin = async (provider: 'github' | 'google') => {
        try {
            await signInWithOAuth(provider);
        } catch (err: any) {
            setError(err.message);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center p-4 bg-page">
            {/* Animated Background */}

            <div
                className="w-full max-w-md"
            >
                {/* Logo */}
                <Link href="/" className="block text-center text-[28px] font-bold tracking-tight text-ink mb-8">Eventora</Link>

                <Card>
                    <CardHeader className="text-center">
                        <CardTitle className="text-[28px] font-bold">Create your account</CardTitle>
                        <CardDescription className="text-base">
                            Free to use. Create events, or find ones to attend.
                        </CardDescription>
                    </CardHeader>

                    <CardContent>
                        {/* Error Message */}
                        {error && (
                            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-500/50 text-danger text-sm">
                                {error}
                            </div>
                        )}

                        <form onSubmit={handleRegister} className="space-y-4">
                            {/* Name Input */}
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-text-primary">Full name</label>
                                <div className="relative">
                                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-secondary" />
                                    <input
                                        type="text"
                                        name="name"
                                        value={formData.name}
                                        onChange={handleChange}
                                        placeholder="Your name"
                                        className="w-full pl-11 pr-4 py-3 bg-white border border-line rounded-lg focus:outline-none focus:border-ink focus:ring-2 focus:ring-ink/10 transition-all text-ink placeholder:text-text-muted"
                                        required
                                    />
                                </div>
                            </div>

                            {/* Email Input */}
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-text-primary">Email</label>
                                <div className="relative">
                                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-secondary" />
                                    <input
                                        type="email"
                                        name="email"
                                        value={formData.email}
                                        onChange={handleChange}
                                        placeholder="your@email.com"
                                        className="w-full pl-11 pr-4 py-3 bg-white border border-line rounded-lg focus:outline-none focus:border-ink focus:ring-2 focus:ring-ink/10 transition-all text-ink placeholder:text-text-muted"
                                        required
                                    />
                                </div>
                            </div>

                            {/* Password Input */}
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-text-primary">Password</label>
                                <div className="relative">
                                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-secondary" />
                                    <input
                                        type="password"
                                        name="password"
                                        value={formData.password}
                                        onChange={handleChange}
                                        placeholder="••••••••"
                                        className="w-full pl-11 pr-4 py-3 bg-white border border-line rounded-lg focus:outline-none focus:border-ink focus:ring-2 focus:ring-ink/10 transition-all text-ink placeholder:text-text-muted"
                                        required
                                        minLength={8}
                                    />
                                </div>
                                <p className="text-xs text-text-muted">Must be at least 8 characters</p>
                            </div>

                            {/* Confirm Password Input */}
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-text-primary">Confirm password</label>
                                <div className="relative">
                                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-secondary" />
                                    <input
                                        type="password"
                                        name="confirmPassword"
                                        value={formData.confirmPassword}
                                        onChange={handleChange}
                                        placeholder="••••••••"
                                        className="w-full pl-11 pr-4 py-3 bg-white border border-line rounded-lg focus:outline-none focus:border-ink focus:ring-2 focus:ring-ink/10 transition-all text-ink placeholder:text-text-muted"
                                        required
                                    />
                                </div>
                            </div>

                            {/* Submit Button */}
                            <Button
                                type="submit"
                                variant="gradient"
                                size="lg"
                                className="w-full group"
                                disabled={isLoading}
                            >
                                {isLoading ? (
                                    <>
                                        <div className="w-5 h-5 border-2 border-line border-t-white rounded-full animate-spin mr-2" />
                                        Creating account...
                                    </>
                                ) : (
                                    <>Create account</>
                                )}
                            </Button>
                        </form>

                        {/* Divider */}
                        <div className="relative my-6">
                            <div className="absolute inset-0 flex items-center">
                                <div className="w-full border-t border-line"></div>
                            </div>
                            <div className="relative flex justify-center text-sm">
                                <span className="bg-white px-2 text-slate">or continue with</span>
                            </div>
                        </div>

                        {/* Social Login */}
                        <div className="grid grid-cols-2 gap-3">
                            <Button
                                type="button"
                                variant="glass"
                                className="w-full"
                                onClick={() => handleOAuthLogin('github')}
                            >
                                <Github className="w-5 h-5 mr-2" />
                                GitHub
                            </Button>
                            <Button
                                type="button"
                                variant="glass"
                                className="w-full"
                                onClick={() => handleOAuthLogin('google')}
                            >
                                <Chrome className="w-5 h-5 mr-2" />
                                Google
                            </Button>
                        </div>

                        {/* Sign In Link */}
                        <p className="text-center text-sm text-text-secondary mt-6">
                            Already have an account?{' '}
                            <Link href="/login" className="text-primary hover:text-ink font-semibold transition-colors">
                                Sign in
                            </Link>
                        </p>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
