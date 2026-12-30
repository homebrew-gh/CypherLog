// NOTE: This file is stable and usually should not be modified.
// It is important that all functionality in this file is preserved, and should only be modified if explicitly requested.

import React, { useRef, useState, useEffect } from 'react';
import { AlertTriangle, ChevronDown, ExternalLink, QrCode, Shield, Info, Camera, X, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { useLoginActions } from '@/hooks/useLoginActions';
import { useCapacitorAndroid } from '@/hooks/useCapacitorAndroid';
import { DialogTitle } from '@radix-ui/react-dialog';
import { NostrConnectLogin, type NostrConnectResult } from './NostrConnectLogin';
import { logger } from '@/lib/logger';
import { AmberSigner } from '@/lib/capacitor/amberSignerPlugin';

interface LoginDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onLogin: () => void;
}

const validateBunkerUri = (uri: string) => {
  return uri.startsWith('bunker://');
};

const LoginDialog: React.FC<LoginDialogProps> = ({ isOpen, onClose, onLogin }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [bunkerUri, setBunkerUri] = useState('');
  const [errors, setErrors] = useState<{
    bunker?: string;
    extension?: string;
    qr?: string;
    amber?: string;
  }>({});
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [activeTab, setActiveTab] = useState<string>('bunker');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const login = useLoginActions();
  const isAndroidApp = useCapacitorAndroid();
  const [isMoreOptionsOpen, setIsMoreOptionsOpen] = useState(false);

  // Reset all state when dialog opens/closes
  useEffect(() => {
    if (isOpen) {
      setIsLoading(false);
      setBunkerUri('');
      setErrors({});
      setShowQrScanner(false);
      setActiveTab('bunker');
    } else {
      stopQrScanner();
    }
  }, [isOpen, isAndroidApp]);

  // Clean up camera on unmount
  useEffect(() => {
    return () => {
      stopQrScanner();
    };
  }, []);

  const stopQrScanner = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setShowQrScanner(false);
  };

  const startQrScanner = async () => {
    setErrors(prev => ({ ...prev, qr: undefined }));

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }
      });

      streamRef.current = stream;
      setShowQrScanner(true);

      setTimeout(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current;
          videoRef.current.play();
          scanQrCode();
        }
      }, 100);
    } catch (error) {
      logger.error('Failed to access camera:', error);
      setErrors(prev => ({
        ...prev,
        qr: 'Could not access camera. Please check permissions or enter the bunker URI manually.'
      }));
    }
  };

  const scanQrCode = () => {
    if (!videoRef.current || !streamRef.current) return;

    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');

    const checkForQR = async () => {
      if (!streamRef.current || !context) return;

      if (video.readyState === video.HAVE_ENOUGH_DATA) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        context.drawImage(video, 0, 0, canvas.width, canvas.height);

        try {
          if ('BarcodeDetector' in window) {
            const barcodeDetector = new (window as unknown as { BarcodeDetector: new (options: { formats: string[] }) => { detect: (source: HTMLCanvasElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector({
              formats: ['qr_code']
            });
            const barcodes = await barcodeDetector.detect(canvas);

            if (barcodes.length > 0) {
              const value = barcodes[0].rawValue;
              if (validateBunkerUri(value)) {
                setBunkerUri(value);
                stopQrScanner();
                return;
              }
            }
          }
        } catch {
          // BarcodeDetector not supported or failed, continue scanning
        }
      }

      if (streamRef.current) {
        requestAnimationFrame(checkForQR);
      }
    };

    checkForQR();
  };

  const handleExtensionLogin = async () => {
    setIsLoading(true);
    setErrors(prev => ({ ...prev, extension: undefined }));

    try {
      if (!('nostr' in window)) {
        throw new Error('Nostr extension not found. Please install a NIP-07 extension.');
      }
      await login.extension();
      onLogin();
      onClose();
    } catch (e: unknown) {
      const error = e as Error;
      logger.error('Extension login failed:', error);
      setErrors(prev => ({
        ...prev,
        extension: error instanceof Error ? error.message : 'Extension login failed'
      }));
    } finally {
      setIsLoading(false);
    }
  };

  const handleBunkerLogin = async () => {
    if (!bunkerUri.trim()) {
      setErrors(prev => ({ ...prev, bunker: 'Please enter a bunker URI' }));
      return;
    }

    if (!validateBunkerUri(bunkerUri)) {
      setErrors(prev => ({ ...prev, bunker: 'Invalid bunker URI format. Must start with bunker://' }));
      return;
    }

    setIsLoading(true);
    setErrors(prev => ({ ...prev, bunker: undefined }));

    try {
      await login.bunker(bunkerUri);
      onLogin();
      onClose();
      setBunkerUri('');
    } catch {
      setErrors(prev => ({
        ...prev,
        bunker: 'Failed to connect to bunker. Please check the URI and try again.'
      }));
    } finally {
      setIsLoading(false);
    }
  };

  const handleNostrConnect = async (result: NostrConnectResult) => {
    setIsLoading(true);
    setErrors({});

    try {
      await login.nostrconnect(result.remotePubkey, result.userPubkey, result.clientNsec, result.relayUrl);
      onLogin();
      onClose();
    } catch (err) {
      logger.error('[LoginDialog] NostrConnect login failed:', err);
      setErrors(prev => ({
        ...prev,
        bunker: 'Failed to save login. Please try again.'
      }));
    } finally {
      setIsLoading(false);
    }
  };

  const hasExtension = 'nostr' in window;
  const [amberInstalled, setAmberInstalled] = useState<boolean | null>(null);

  useEffect(() => {
    if (!isOpen || !isAndroidApp) {
      setAmberInstalled(null);
      return;
    }
    let cancelled = false;
    AmberSigner.isAvailable()
      .then((r) => {
        if (!cancelled) setAmberInstalled(r.installed);
      })
      .catch(() => {
        if (!cancelled) setAmberInstalled(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, isAndroidApp]);

  const handleAmberLogin = async () => {
    setIsLoading(true);
    setErrors((prev) => ({ ...prev, amber: undefined }));
    try {
      await login.amberAndroid();
      onLogin();
      onClose();
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Amber login failed';
      logger.error('[LoginDialog] Amber login failed:', e);
      setErrors((prev) => ({ ...prev, amber: message }));
    } finally {
      setIsLoading(false);
    }
  };

  const renderBunkerTab = () => (
    <div className="space-y-4">
      {showQrScanner ? (
        <div className="relative rounded-lg overflow-hidden bg-black aspect-square">
          <video
            ref={videoRef}
            className="w-full h-full object-cover"
            playsInline
            muted
          />
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-48 h-48 border-2 border-white/50 rounded-lg" />
          </div>
          <Button
            variant="secondary"
            size="sm"
            className="absolute top-2 right-2"
            onClick={stopQrScanner}
          >
            <X className="h-4 w-4" />
          </Button>
          <p className="absolute bottom-2 left-0 right-0 text-center text-xs text-white/80">
            Point camera at bunker QR code
          </p>
        </div>
      ) : (
        <form onSubmit={(e) => {
          e.preventDefault();
          void handleBunkerLogin();
        }} className='space-y-3'>
          <div className='space-y-2'>
            <div className="flex gap-2">
              <Input
                id='bunkerUri'
                value={bunkerUri}
                onChange={(e) => {
                  setBunkerUri(e.target.value);
                  if (errors.bunker) setErrors(prev => ({ ...prev, bunker: undefined }));
                }}
                className={`flex-1 rounded-lg ${errors.bunker ? 'border-red-500' : ''}`}
                placeholder='bunker://...'
                autoComplete="off"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => void startQrScanner()}
                title="Scan QR Code"
              >
                <Camera className="h-4 w-4" />
              </Button>
            </div>
            {errors.bunker && (
              <p className="text-sm text-red-500">{errors.bunker}</p>
            )}
            {errors.qr && (
              <p className="text-sm text-amber-600">{errors.qr}</p>
            )}
          </div>

          <Button
            type="submit"
            size="lg"
            className='w-full'
            disabled={isLoading || !bunkerUri.trim()}
          >
            {isLoading ? 'Connecting...' : 'Connect'}
          </Button>
        </form>
      )}

      <a
        href="https://nostrlogin.org"
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors"
      >
        <Info className="h-3.5 w-3.5" />
        <span>What is a remote signer (bunker)?</span>
        <ExternalLink className="h-3 w-3" />
      </a>
    </div>
  );

  const renderNostrConnectTab = () => (
    <NostrConnectLogin
      onConnect={handleNostrConnect}
      onError={(error) => {
        setErrors(prev => ({
          ...prev,
          bunker: error.message
        }));
      }}
    />
  );

  const renderTabs = () => (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
      <TabsList className="grid w-full h-auto grid-cols-2 bg-muted/80 rounded-lg mb-4">
        <TabsTrigger value="bunker" className="flex items-center gap-1 sm:gap-2 px-1.5 sm:px-3 text-xs sm:text-sm min-w-0">
          <QrCode className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline truncate">Remote Signer</span>
          <span className="sm:hidden truncate">Bunker</span>
        </TabsTrigger>
        <TabsTrigger value="connect" className="flex items-center gap-1 sm:gap-2 px-1.5 sm:px-3 text-xs sm:text-sm min-w-0">
          <Smartphone className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline truncate">Nostr Connect</span>
          <span className="sm:hidden truncate">Connect</span>
        </TabsTrigger>
      </TabsList>

      <TabsContent value='bunker'>
        {renderBunkerTab()}
      </TabsContent>

      <TabsContent value='connect'>
        {renderNostrConnectTab()}
      </TabsContent>
    </Tabs>
  );

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-[95vw] sm:max-w-md max-h-[90dvh] p-0 sm:p-0 gap-6 overflow-hidden rounded-2xl overflow-y-auto">
        <DialogHeader className="px-4 sm:px-6 pt-6">
          <DialogTitle className="text-lg font-semibold leading-none tracking-tight text-center">
            Connect a Nostr signer
          </DialogTitle>
          {isAndroidApp && (
            <p className="text-center text-xs text-muted-foreground pt-2 px-2">
              Sign in with Amber (NIP-55).
            </p>
          )}
        </DialogHeader>

        {!isAndroidApp && (
          <div className="flex size-32 text-6xl bg-primary/10 rounded-full items-center justify-center justify-self-center">
            <Shield className="h-14 w-14 text-primary" />
          </div>
        )}

        <div className='px-4 sm:px-6 pb-6 space-y-4 overflow-y-auto'>
          {isAndroidApp && (
            <div className="space-y-2">
              {errors.amber && (
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>{errors.amber}</AlertDescription>
                </Alert>
              )}
              <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40 space-y-2">
                <p className="text-xs text-amber-900 dark:text-amber-200">
                  CypherLog only asks Amber to sign a one-time NIP-98 sign-in event (kind 27235) to
                  verify your account with your server.
                </p>
                <Button
                  className="w-full h-11"
                  onClick={() => void handleAmberLogin()}
                  disabled={isLoading || amberInstalled === false}
                >
                  {isLoading ? 'Opening Amber…' : 'Connect Amber'}
                </Button>
                {amberInstalled === false && (
                  <p className="text-xs text-muted-foreground text-center">
                    Install{' '}
                    <a
                      href="https://f-droid.org/packages/com.greenart7c3.nostrsigner/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline"
                    >
                      Amber on F-Droid
                    </a>{' '}
                    or{' '}
                    <a
                      href="https://github.com/greenart7c3/Amber/releases"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline"
                    >
                      GitHub
                    </a>
                    .
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Extension Login - website only */}
          {hasExtension && !isAndroidApp && (
            <div className="space-y-3">
              {errors.extension && (
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>{errors.extension}</AlertDescription>
                </Alert>
              )}
              <Button
                className="w-full h-12 px-9"
                onClick={() => void handleExtensionLogin()}
                disabled={isLoading}
              >
                {isLoading ? 'Connecting...' : 'Use browser extension'}
              </Button>
            </div>
          )}

          {isAndroidApp ? null : hasExtension ? (
            <Collapsible className="space-y-4" open={isMoreOptionsOpen} onOpenChange={setIsMoreOptionsOpen}>
              <CollapsibleTrigger asChild>
                <button className="w-full flex items-center justify-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors">
                  <span>More Options</span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${isMoreOptionsOpen ? 'rotate-180' : ''}`} />
                </button>
              </CollapsibleTrigger>

              <CollapsibleContent>
                {renderTabs()}
              </CollapsibleContent>
            </Collapsible>
          ) : (
            renderTabs()
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default LoginDialog;
