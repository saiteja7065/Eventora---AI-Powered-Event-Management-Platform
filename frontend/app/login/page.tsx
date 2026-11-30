'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Mail, Lock, Github, Chrome } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';

export default function LoginPage() {
    const router = useRouter();
    const { signIn, signInWithOAuth, user, loading } = useAuth();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');

    // Redirect if already authenticated
    useEffect(() => {
        if (!loading && user) {
            router.push('/dashboard');
        }
    }, [user, loading, router]);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        setError('');

        try {
            const { error: authError } = await signIn(email, password);

            if (authError) {
                setError(authError.message);
                setIsLoading(false);
            } else {
                // Success: wait for auth state change, which will trigger redirect
                // Don't reset loading here - let the redirect happen
                router.push('/dashboard');
            }
        } catch (err: any) {
            setError(err.message || 'An unexpected error occurred');
            setIsLoading(false);
        }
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

            <div
                className="w-full max-w-md"
            >
                {/* Logo */}
                <Link href="/" className="block text-center text-[28px] font-bold tracking-tight text-ink mb-8">Eventora</Link>

                <Card>
                    <CardHeader className="text-center">
                        <CardTitle className="text-[28px] font-bold">Sign in</CardTitle>
                        <CardDescription className="text-base">
                            Welcome back. Sign in to manage your events and tickets.
                        </CardDescription>
                    </CardHeader>

                    <CardContent>
                        {/* Error Message */}
                        {error && (
                            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-500/50 text-danger text-sm">
                                {error}
                            </div>
                        )}

                        <form onSubmit={handleLogin} className="space-y-4">
                            {/* Email Input */}
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-text-primary">Email</label>
                                <div className="relative">
                                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-secondary" />
                                    <input
                                        type="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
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
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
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
                                        Signing in...
                                    </>
                                ) : (
                                    <>Sign in</>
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

                        {/* Sign Up Link */}
                        <p className="text-center text-sm text-text-secondary mt-6">
                            Don't have an account?{' '}
                            <Link href="/register" className="text-primary hover:text-ink font-semibold transition-colors">
                                Sign up
                            </Link>
                        </p>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
