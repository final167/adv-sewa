 import { useState, useRef, useEffect } from 'react';
 import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
 import { backend } from '@/integrations/firebase/backend';
 import { useAuth } from '@/hooks/useAuth';
 import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
 import { Button } from '@/components/ui/button';
 import { Input } from '@/components/ui/input';
 import { Label } from '@/components/ui/label';
 import { toast } from 'sonner';
 import { Building2, CreditCard, QrCode, Save, Upload, Loader2, Trash2 } from 'lucide-react';
 
 interface ClerkPaymentDetailsProps {
   clerkId?: string; // For admin editing another clerk's details
   readOnly?: boolean;
 }
 
 export function ClerkPaymentDetails({ clerkId, readOnly = false }: ClerkPaymentDetailsProps) {
   const { user } = useAuth();
   const queryClient = useQueryClient();
   const targetClerkId = clerkId || user?.id;
   const qrInputRef = useRef<HTMLInputElement>(null);
   
   const [saving, setSaving] = useState(false);
   const [uploadingQr, setUploadingQr] = useState(false);
   const [formData, setFormData] = useState({
     account_holder_name: '',
     account_number: '',
     ifsc_code: '',
     upi_id: '',
     qr_image_url: '',
   });
 
   const { data: paymentDetails, isLoading } = useQuery({
     queryKey: ['clerk-payment-details', targetClerkId],
     queryFn: async () => {
       const { data, error } = await backend
         .from('clerk_payment_details')
         .select('*')
         .eq('clerk_id', targetClerkId)
         .maybeSingle();
       if (error) throw error;
       return data;
     },
     enabled: !!targetClerkId,
   });
 
   useEffect(() => {
     if (paymentDetails) {
       setFormData({
         account_holder_name: paymentDetails.account_holder_name || '',
         account_number: paymentDetails.account_number || '',
         ifsc_code: paymentDetails.ifsc_code || '',
         upi_id: paymentDetails.upi_id || '',
         qr_image_url: paymentDetails.qr_image_url || '',
       });
     }
   }, [paymentDetails]);
 
   const saveMutation = useMutation({
     mutationFn: async () => {
       if (!targetClerkId) return;
       
       if (paymentDetails) {
         // Update existing
         const { error } = await backend
           .from('clerk_payment_details')
           .update({
             account_holder_name: formData.account_holder_name || null,
             account_number: formData.account_number || null,
             ifsc_code: formData.ifsc_code || null,
             upi_id: formData.upi_id || null,
           })
           .eq('clerk_id', targetClerkId);
         if (error) throw error;
       } else {
         // Insert new
         const { error } = await backend
           .from('clerk_payment_details')
           .insert({
             clerk_id: targetClerkId,
             account_holder_name: formData.account_holder_name || null,
             account_number: formData.account_number || null,
             ifsc_code: formData.ifsc_code || null,
             upi_id: formData.upi_id || null,
           });
         if (error) throw error;
       }
     },
     onSuccess: () => {
       queryClient.invalidateQueries({ queryKey: ['clerk-payment-details', targetClerkId] });
       toast.success('Payment details saved');
     },
     onError: (error: Error) => {
       toast.error(error.message);
     },
   });
 
   const handleQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
     const file = e.target.files?.[0];
     if (!file || !targetClerkId) return;
 
     if (!file.type.startsWith('image/')) {
       toast.error('Please upload an image file');
       return;
     }
 
     setUploadingQr(true);
     try {
       // Delete existing QR if any
       if (formData.qr_image_url) {
         const existingPath = formData.qr_image_url.split('/clerk-payment-qr/')[1]?.split('?')[0];
         if (existingPath) {
           await backend.storage.from('clerk-payment-qr').remove([existingPath]);
         }
       }
 
       const fileExt = file.name.split('.').pop();
       const filePath = `${targetClerkId}/qr-code.${fileExt}`;
 
       const { error: uploadError } = await backend.storage
         .from('clerk-payment-qr')
         .upload(filePath, file, { upsert: true });
 
       if (uploadError) throw uploadError;
 
       const { data: { publicUrl } } = backend.storage
         .from('clerk-payment-qr')
         .getPublicUrl(filePath);
 
       // Images are stored inline (data URL), so no cache-buster suffix.
       const urlWithCacheBuster = publicUrl;
 
       // Update or insert payment details with QR URL
       if (paymentDetails) {
         await backend
           .from('clerk_payment_details')
           .update({ qr_image_url: urlWithCacheBuster })
           .eq('clerk_id', targetClerkId);
       } else {
         await backend
           .from('clerk_payment_details')
           .insert({ clerk_id: targetClerkId, qr_image_url: urlWithCacheBuster });
       }
 
       setFormData(prev => ({ ...prev, qr_image_url: urlWithCacheBuster }));
       queryClient.invalidateQueries({ queryKey: ['clerk-payment-details', targetClerkId] });
       toast.success('QR Code uploaded');
     } catch (error) {
       toast.error('Failed to upload QR code');
     } finally {
       setUploadingQr(false);
       if (qrInputRef.current) qrInputRef.current.value = '';
     }
   };
 
   const handleRemoveQr = async () => {
     if (!targetClerkId) return;
     
     setUploadingQr(true);
     try {
       if (formData.qr_image_url) {
         const existingPath = formData.qr_image_url.split('/clerk-payment-qr/')[1]?.split('?')[0];
         if (existingPath) {
           await backend.storage.from('clerk-payment-qr').remove([existingPath]);
         }
       }
 
       await backend
         .from('clerk_payment_details')
         .update({ qr_image_url: null })
         .eq('clerk_id', targetClerkId);
 
       setFormData(prev => ({ ...prev, qr_image_url: '' }));
       queryClient.invalidateQueries({ queryKey: ['clerk-payment-details', targetClerkId] });
       toast.success('QR Code removed');
     } catch (error) {
       toast.error('Failed to remove QR code');
     } finally {
       setUploadingQr(false);
     }
   };
 
   const handleSave = async () => {
     setSaving(true);
     try {
       await saveMutation.mutateAsync();
     } finally {
       setSaving(false);
     }
   };
 
   if (isLoading) {
     return (
       <Card>
         <CardContent className="py-8 flex justify-center">
           <Loader2 className="w-6 h-6 animate-spin" />
         </CardContent>
       </Card>
     );
   }
 
    return (
      <div className="space-y-4">
        {/* Informational Note */}
        <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg">
          <p className="text-sm text-amber-800 dark:text-amber-200">
            <strong>Note:</strong> To receive payments, please ensure that at least ONE of the following payment details is filled: Bank Account, UPI ID, or QR Code.
          </p>
        </div>

        {/* Bank Details */}
       <Card>
         <CardHeader>
           <CardTitle className="text-base flex items-center gap-2">
             <Building2 className="w-4 h-4" />
             Bank Account Details
           </CardTitle>
         </CardHeader>
         <CardContent className="space-y-4">
           <div className="space-y-2">
             <Label>Account Holder Name</Label>
             <Input
               value={formData.account_holder_name}
               onChange={(e) => setFormData(prev => ({ ...prev, account_holder_name: e.target.value }))}
               placeholder="Full name as per bank"
               disabled={readOnly}
             />
           </div>
           <div className="space-y-2">
             <Label>Account Number</Label>
             <Input
               value={formData.account_number}
               onChange={(e) => setFormData(prev => ({ ...prev, account_number: e.target.value }))}
               placeholder="Account number"
               disabled={readOnly}
             />
           </div>
           <div className="space-y-2">
             <Label>IFSC Code</Label>
             <Input
               value={formData.ifsc_code}
               onChange={(e) => setFormData(prev => ({ ...prev, ifsc_code: e.target.value }))}
               placeholder="e.g. SBIN0001234"
               disabled={readOnly}
             />
           </div>
         </CardContent>
       </Card>
 
       {/* UPI Details */}
       <Card>
         <CardHeader>
           <CardTitle className="text-base flex items-center gap-2">
             <CreditCard className="w-4 h-4" />
             UPI Details
           </CardTitle>
         </CardHeader>
         <CardContent>
           <div className="space-y-2">
             <Label>UPI ID</Label>
             <Input
               value={formData.upi_id}
               onChange={(e) => setFormData(prev => ({ ...prev, upi_id: e.target.value }))}
               placeholder="example@upi"
               disabled={readOnly}
             />
           </div>
         </CardContent>
       </Card>
 
       {/* QR Code */}
       <Card>
         <CardHeader>
           <CardTitle className="text-base flex items-center gap-2">
             <QrCode className="w-4 h-4" />
             Payment QR Code
           </CardTitle>
         </CardHeader>
         <CardContent>
           <input
             type="file"
             ref={qrInputRef}
             accept="image/*"
             onChange={handleQrUpload}
             className="hidden"
             disabled={readOnly}
           />
 
           {formData.qr_image_url ? (
             <div className="space-y-3">
               <div className="flex justify-center">
                 <img 
                   src={formData.qr_image_url} 
                   alt="Payment QR Code" 
                   className="w-40 h-40 object-contain rounded-lg border bg-white"
                 />
               </div>
               {!readOnly && (
                 <div className="flex gap-2">
                   <Button
                     variant="outline"
                     className="flex-1"
                     onClick={() => qrInputRef.current?.click()}
                     disabled={uploadingQr}
                   >
                     {uploadingQr ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
                     Replace
                   </Button>
                   <Button variant="destructive" onClick={handleRemoveQr} disabled={uploadingQr}>
                     <Trash2 className="w-4 h-4" />
                   </Button>
                 </div>
               )}
             </div>
           ) : (
             <div className="text-center py-6 border-2 border-dashed rounded-lg">
               <QrCode className="w-8 h-8 mx-auto text-muted-foreground mb-2" />
               <p className="text-sm text-muted-foreground mb-3">No QR code uploaded</p>
               {!readOnly && (
                 <Button variant="outline" onClick={() => qrInputRef.current?.click()} disabled={uploadingQr}>
                   {uploadingQr ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
                   Upload QR Code
                 </Button>
               )}
             </div>
           )}
         </CardContent>
       </Card>
 
       {!readOnly && (
         <Button className="w-full" onClick={handleSave} disabled={saving}>
           <Save className="w-4 h-4 mr-2" />
           {saving ? 'Saving...' : 'Save Payment Details'}
         </Button>
       )}
     </div>
   );
 }