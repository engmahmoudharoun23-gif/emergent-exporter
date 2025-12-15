import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate, useParams } from 'react-router-dom';
import Layout from '../components/Layout';
import { toast } from 'react-toastify';
import { PROJECT_GOVERNORATES, getGovernoratesByProjects } from '../utils/projectGovernoratesMap';
import imageCompression from 'browser-image-compression';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function ReportForm({ user, onLogout }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [locationSuccess, setLocationSuccess] = useState(false);
  const [formData, setFormData] = useState({
    report_number: '', license_number: '', report_type: 'ترابي',
    status: 'تم الإصلاح', governorate: '', project: 'مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط', 
    depth_meters: '', diameter_mm: '', contractor: 'شركة الشرهان', 
    latitude: '', longitude: '', asphalt_license_issued: false,
    notes: '',
    created_at: '', closed_at: ''
  });
  const [images, setImages] = useState([]);
  const [existingImages, setExistingImages] = useState([]);
  const [contractors, setContractors] = useState([]);
  const [compressingImages, setCompressingImages] = useState(false);
  const [compressionProgress, setCompressionProgress] = useState(0);
  
  // المحافظات المتاحة حسب صلاحيات المستخدم
  const availableGovernorates = user.governorates && user.governorates.length > 0 
    ? user.governorates // المحافظات المحددة للمستخدم
    : Object.values(PROJECT_GOVERNORATES).flat(); // إذا لم يكن له محافظات محددة (admin أو جميع المحافظات)، يرى كل المحافظات
  
  // جلب المقاولين عند تغيير المشروع
  useEffect(() => {
    if (formData.project) {
      fetchContractors(formData.project);
    }
  }, [formData.project]);
  
  const deleteExistingImage = async (index) => {
    if (!id) {
      // إذا كان إنشاء جديد، حذف من الـ state فقط
      setExistingImages(existingImages.filter((_, i) => i !== index));
      return;
    }
    
    if (window.confirm('هل أنت متأكد من حذف هذه الصورة؟')) {
      try {
        await axios.delete(`${API}/reports/${id}/images/${index}`);
        setExistingImages(existingImages.filter((_, i) => i !== index));
      } catch (error) {
        console.error('Failed to delete image:', error);
        toast.error('حدث خطأ في حذف الصورة');
      }
    }
  };

  useEffect(() => {
    if (id) fetchReport();
  }, [id]);

  // الحصول على الموقع تلقائياً عند فتح صفحة إضافة بلاغ جديد
  useEffect(() => {
    // فقط للبلاغات الجديدة (ليس للتعديل)
    if (!id && navigator.geolocation) {
      console.log('🔄 محاولة الحصول على الموقع تلقائياً...');
      
      // استخدام إعدادات أقل صرامة لتحسين التوافق
      const options = {
        enableHighAccuracy: false, // استخدام دقة عادية بدلاً من عالية
        timeout: 15000, // وقت أطول
        maximumAge: 30000 // السماح بموقع محفوظ حديثاً
      };
      
      // محاولة الحصول على الموقع
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const lat = position.coords.latitude.toFixed(6);
          const lon = position.coords.longitude.toFixed(6);
          
          console.log('✅ تم الحصول على الموقع:', lat, lon);
          
          setFormData(prev => {
            // تحديث فقط إذا كانت الحقول فارغة
            if (!prev.latitude && !prev.longitude) {
              // عرض رسالة نجاح
              setLocationSuccess(true);
              setTimeout(() => setLocationSuccess(false), 5000);
              
              return {
                ...prev,
                latitude: lat,
                longitude: lon
              };
            }
            return prev;
          });
        },
        (error) => {
          console.log('⚠️ لم يتم الحصول على الموقع:', error.code, error.message);
          // لا نعرض تنبيه - فقط نترك الحقول فارغة للإدخال اليدوي
          // المستخدم يمكنه الضغط على زر "الموقع الحالي" لاحقاً
        },
        options
      );
    }
  }, [id]);

  const fetchContractors = async (project) => {
    try {
      const response = await axios.get(`${API}/contractors?project=${encodeURIComponent(project)}`);
      setContractors(response.data);
    } catch (error) {
      console.error('Failed to fetch contractors:', error);
      setContractors([]);
    }
  };

  // دالة للتحقق من صلاحيات التعديل
  const canEdit = (report) => {
    // Admin (بيت الخبرة) - يمكنه التعديل على كل شيء
    if (user.role === 'admin') {
      return true;
    }
    
    // المهندس مدحت - يمكنه التعديل على المشاريع الشمالية والجنوبية
    if (user.username === 'مدحت' || user.username === 'Medhat' || user.full_name?.includes('مدحت')) {
      const allowedProjects = [
        'مشروع إصلاح أعمال المحافظات الشمالية - القطاع الأوسط',
        'مشروع إصلاح أعمال المحافظات الجنوبية - القطاع الأوسط'
      ];
      return allowedProjects.includes(report.project);
    }
    
    // المهندس محمود هارون - يمكنه التعديل على المشروع الغربي
    if (user.username === 'mahmoud_haroun' || user.username === 'Eng Mahmoud Haroun' || 
        user.full_name?.includes('محمود') && user.full_name?.includes('هارون')) {
      return report.project === 'مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط';
    }
    
    // المستوى الثالث وباقي المستخدمين - لا يمكنهم التعديل
    return false;
  };

  const fetchReport = async () => {
    try {
      const response = await axios.get(`${API}/reports/${id}`);
      const report = response.data;
      
      // التحقق من الصلاحيات
      if (!canEdit(report)) {
        toast.error('❌ ليس لديك صلاحية لتعديل هذا البلاغ');
        navigate('/reports');
        return;
      }
      
      setFormData({
        report_number: report.report_number,
        license_number: report.license_number,
        report_type: report.report_type,
        status: report.status,
        governorate: report.governorate,
        project: report.project || '',
        depth_meters: report.depth_meters,
        diameter_mm: report.diameter_mm,
        contractor: report.contractor,
        latitude: report.latitude || '',
        longitude: report.longitude || '',
        asphalt_license_issued: report.asphalt_license_issued || false,
        notes: report.notes || '',
        created_at: report.created_at ? new Date(report.created_at).toISOString().split('T')[0] : '',
        closed_at: report.closed_at ? new Date(report.closed_at).toISOString().split('T')[0] : ''
      });
      setExistingImages(report.images || []);
    } catch (error) {
      console.error('Failed to fetch report:', error);
      toast.error('حدث خطأ في تحميل البلاغ');
    }
  };

  // دالة للحصول على اسم الحي من الإحداثيات
  const getNeighborhoodFromCoordinates = async (lat, lng) => {
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=ar`,
        {
          headers: {
            'User-Agent': 'WFM-App'
          }
        }
      );
      const data = await response.json();
      
      // محاولة الحصول على اسم الحي من البيانات المرجعة
      const neighborhood = data.address?.suburb || 
                          data.address?.neighbourhood || 
                          data.address?.quarter || 
                          data.address?.district || 
                          data.address?.city_district || 
                          'غير محدد';
      
      return neighborhood;
    } catch (error) {
      console.error('خطأ في تحديد الحي:', error);
      return 'غير محدد';
    }
  };

  // دالة لإضافة watermark على الصورة
  const addWatermarkToImage = async (file, watermarkText) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target.result;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          
          canvas.width = img.width;
          canvas.height = img.height;
          
          // رسم الصورة
          ctx.drawImage(img, 0, 0);
          
          // إضافة شعار بيت الخبرة كعلامة مائية في الزاوية العليا اليمنى
          const logo = new Image();
          logo.crossOrigin = 'anonymous';
          logo.src = '/bayt-alkhibra-logo.png';
          logo.onload = () => {
            // حجم الشعار (نسبة من عرض الصورة)
            const logoWidth = img.width * 0.25; // 25% من عرض الصورة
            const logoHeight = (logo.height / logo.width) * logoWidth;
            
            // موقع الشعار في الزاوية العليا اليمنى مع شفافية
            ctx.globalAlpha = 0.4; // شفافية 40% لجعله مائي
            ctx.drawImage(logo, img.width - logoWidth - 20, 20, logoWidth, logoHeight);
            ctx.globalAlpha = 1.0; // إعادة الشفافية للنص
            
            // إعداد النص باللون الأزرق
            const fontSize = Math.max(img.width / 30, 20);
            ctx.font = `bold ${fontSize}px Arial`;
            ctx.fillStyle = 'rgba(0, 100, 255, 0.9)'; // لون أزرق
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)'; // حدود بيضاء للوضوح
            ctx.lineWidth = 3;
            
            // تقسيم النص إلى أسطر
            const lines = watermarkText.split('\n');
            const lineHeight = fontSize + 10;
            const startY = img.height - (lines.length * lineHeight) - 20;
            
            // رسم النص
            lines.forEach((line, index) => {
              const y = startY + (index * lineHeight);
              ctx.strokeText(line, 20, y);
              ctx.fillText(line, 20, y);
            });
            
            canvas.toBlob((blob) => {
              resolve(new File([blob], file.name, { type: 'image/jpeg' }));
            }, 'image/jpeg', 0.9);
          };
          
          logo.onerror = () => {
            // في حالة فشل تحميل الشعار، نكمل بدون الشعار
            const fontSize = Math.max(img.width / 30, 20);
            ctx.font = `bold ${fontSize}px Arial`;
            ctx.fillStyle = 'rgba(0, 100, 255, 0.9)';
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.lineWidth = 3;
            
            const lines = watermarkText.split('\n');
            const lineHeight = fontSize + 10;
            const startY = img.height - (lines.length * lineHeight) - 20;
            
            lines.forEach((line, index) => {
              const y = startY + (index * lineHeight);
              ctx.strokeText(line, 20, y);
              ctx.fillText(line, 20, y);
            });
            
            canvas.toBlob((blob) => {
              resolve(new File([blob], file.name, { type: 'image/jpeg' }));
            }, 'image/jpeg', 0.9);
          };
        };
      };
      reader.onerror = reject;
    });
  };

  // دالة التقاط صورة من الكاميرا
  const captureFromCamera = async () => {
    try {
      // طلب الإذن للوصول للكاميرا
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'environment' } // استخدام الكاميرا الخلفية
      });
      
      // إنشاء عنصر فيديو
      const video = document.createElement('video');
      video.srcObject = stream;
      video.play();
      
      // إنشاء modal للكاميرا
      const modal = document.createElement('div');
      modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.9);z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;';
      
      video.style.cssText = 'max-width:90%;max-height:70vh;border-radius:8px;';
      
      const captureBtn = document.createElement('button');
      captureBtn.textContent = '📸 التقاط صورة';
      captureBtn.style.cssText = 'margin-top:20px;padding:15px 30px;font-size:18px;background:#3b82f6;color:white;border:none;border-radius:8px;cursor:pointer;';
      
      const closeBtn = document.createElement('button');
      closeBtn.textContent = '✖ إغلاق';
      closeBtn.style.cssText = 'margin-top:10px;padding:15px 30px;font-size:18px;background:#ef4444;color:white;border:none;border-radius:8px;cursor:pointer;';
      
      modal.appendChild(video);
      modal.appendChild(captureBtn);
      modal.appendChild(closeBtn);
      document.body.appendChild(modal);
      
      // عند الضغط على زر الالتقاط
      captureBtn.onclick = async () => {
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0);
        
        canvas.toBlob(async (blob) => {
          const file = new File([blob], `camera_${Date.now()}.jpg`, { type: 'image/jpeg' });
          
          // الحصول على اسم الحي من الإحداثيات
          let neighborhoodName = 'غير محدد';
          if (formData.latitude && formData.longitude) {
            neighborhoodName = await getNeighborhoodFromCoordinates(formData.latitude, formData.longitude);
          }
          
          // إضافة watermark مع اسم الحي واسم المستخدم
          const watermarkText = `رقم البلاغ: ${formData.report_number || 'جديد'}\nالمحافظة: ${formData.governorate || '-'}\nالحي: ${neighborhoodName}\nالإحداثيات: ${formData.latitude || '-'}, ${formData.longitude || '-'}\nالمستخدم: ${user?.username || '-'}\n${new Date().toLocaleString('ar-EG')}`;
          
          const watermarkedImage = await addWatermarkToImage(file, watermarkText);
          
          // إضافة الصورة للقائمة
          setImages(prev => [...prev, watermarkedImage]);
          
          // إيقاف الكاميرا وإغلاق Modal
          stream.getTracks().forEach(track => track.stop());
          document.body.removeChild(modal);
          
          toast.success('✅ تم التقاط الصورة وإضافة المعلومات عليها!');
        }, 'image/jpeg', 0.9);
      };
      
      // عند الضغط على زر الإغلاق
      closeBtn.onclick = () => {
        stream.getTracks().forEach(track => track.stop());
        document.body.removeChild(modal);
      };
      
    } catch (error) {
      console.error('خطأ في الوصول للكاميرا:', error);
      toast.error('❌ لم نتمكن من الوصول للكاميرا. يرجى التأكد من السماح بالوصول للكاميرا في إعدادات المتصفح.');
    }
  };

  // دالة ضغط الصور تلقائياً إلى 3 ميجابايت
  const compressImage = async (imageFile) => {
    // ⚡ ضغط سريع جداً باستخدام Canvas - أسرع من browser-image-compression
    try {
      const maxSizeMB = 3;
      const maxWidthOrHeight = 1920;
      
      // قراءة الصورة
      const imageBitmap = await createImageBitmap(imageFile);
      
      // حساب الأبعاد الجديدة
      let { width, height } = imageBitmap;
      if (width > maxWidthOrHeight || height > maxWidthOrHeight) {
        if (width > height) {
          height = (height / width) * maxWidthOrHeight;
          width = maxWidthOrHeight;
        } else {
          width = (width / height) * maxWidthOrHeight;
          height = maxWidthOrHeight;
        }
      }
      
      // إنشاء canvas
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(imageBitmap, 0, 0, width, height);
      
      // محاولة ضغط تدريجي
      let quality = 0.9;
      let blob = null;
      
      while (quality > 0.5) {
        blob = await new Promise(resolve => {
          canvas.toBlob(resolve, 'image/jpeg', quality);
        });
        
        // إذا كان الحجم أقل من 3MB، نجحنا!
        if (blob.size <= maxSizeMB * 1024 * 1024) {
          break;
        }
        
        quality -= 0.1;
      }
      
      // تحويل blob إلى File
      return new File([blob], imageFile.name, { 
        type: 'image/jpeg',
        lastModified: Date.now()
      });
      
    } catch (error) {
      console.error('خطأ في ضغط الصورة:', error);
      // في حالة الفشل، استخدام المكتبة القديمة كـ fallback
      try {
        const options = {
          maxSizeMB: 3,
          maxWidthOrHeight: 1920,
          useWebWorker: false,
          fileType: 'image/jpeg'
        };
        return await imageCompression(imageFile, options);
      } catch {
        return imageFile;
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage(''); // مسح أي رسالة خطأ سابقة

    try {
      const form = new FormData();
      
      // إضافة البيانات الأساسية
      form.append('report_number', formData.report_number);
      form.append('license_number', formData.license_number);
      form.append('report_type', formData.report_type);
      form.append('status', formData.status);
      form.append('governorate', formData.governorate);
      form.append('project', formData.project);
      form.append('depth_meters', formData.depth_meters);
      form.append('diameter_mm', formData.diameter_mm);
      form.append('contractor', formData.contractor);
      form.append('latitude', formData.latitude || '');
      form.append('longitude', formData.longitude || '');
      form.append('asphalt_license_issued', formData.asphalt_license_issued.toString());
      form.append('notes', formData.notes || '');
      
      // إضافة تاريخ الاستلام (إذا تم إدخاله أو استخدام الآن)
      if (formData.created_at) {
        form.append('created_at', new Date(formData.created_at).toISOString());
      } else if (!id) {
        // للبلاغات الجديدة فقط - استخدام الآن
        form.append('created_at', new Date().toISOString());
      }
      
      // إضافة تاريخ الإغلاق - إرساله دائماً عند التعديل (للسماح بالحذف)
      if (id) {
        // في حالة التعديل
        if (formData.closed_at) {
          form.append('closed_at', new Date(formData.closed_at).toISOString());
          form.append('remove_closed_at', 'false');
        } else {
          // إرسال flag لحذف التاريخ صراحة
          form.append('remove_closed_at', 'true');
        }
      } else if (formData.closed_at) {
        // في حالة الإضافة، أرسله فقط إذا كان موجوداً
        form.append('closed_at', new Date(formData.closed_at).toISOString());
      }
      
      // ⚡ إضافة الصور مباشرة (مضغوطة مسبقاً!)
      images.forEach(image => form.append('images', image));

      // ⚡ رفع مع مؤشر تقدم
      const config = {
        headers: { 'Content-Type': 'multipart/form-data' },
        maxContentLength: Infinity,
        maxBodyLength: Infinity,
        timeout: 120000, // 2 دقيقة
        onUploadProgress: (progressEvent) => {
          const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          console.log(`⚡ رفع: ${percentCompleted}%`);
        }
      };

      if (id) {
        await axios.put(`${API}/reports/${id}`, form, config);
        toast.success('✅ تم تحديث البلاغ بنجاح!');
        navigate('/reports');
      } else {
        await axios.post(`${API}/reports`, form, config);
        toast.success('✅ تم إضافة البلاغ بنجاح!');
        toast.info('📋 يتم مراجعة البلاغ من قبل المهندس محمود هارون - محلل البيانات');
        navigate('/reports');
      }
    } catch (error) {
      console.error('Failed to save report:', error);
      console.error('Error response:', error.response);
      
      // الحصول على رسالة الخطأ
      const errorMsg = error.response?.data?.detail || error.message || 'حدث خطأ غير معروف';
      
      // عرض الرسالة في الصفحة وفي toast
      setErrorMessage(errorMsg);
      toast.error(`❌ فشل في حفظ البلاغ! ${errorMsg}. الرجاء التحقق من البيانات والمحاولة مرة أخرى.`, {
        autoClose: 5000
      });
      
      setLoading(false);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Layout user={user} onLogout={onLogout}>
      <div className="max-w-4xl mx-auto">
        <div className="bg-white rounded-lg shadow p-8">
          <h2 className="text-3xl font-bold text-gray-900 mb-6">{id ? 'تعديل بلاغ' : 'إضافة بلاغ جديد'}</h2>
          
          {/* عرض رسالة الخطأ */}
          {errorMessage && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
              <div className="flex">
                <div className="flex-shrink-0">
                  <span className="text-red-400 text-xl">❌</span>
                </div>
                <div className="mr-3">
                  <h3 className="text-sm font-medium text-red-800">
                    فشل في حفظ البلاغ
                  </h3>
                  <div className="mt-2 text-sm text-red-700">
                    {errorMessage}
                  </div>
                </div>
              </div>
            </div>
          )}
          
          {/* رسالة توضيحية للموقع - فقط للبلاغات الجديدة */}
          {!id && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
              <div className="flex items-start gap-3">
                <span className="text-2xl">📍</span>
                <div className="flex-1">
                  <h3 className="text-sm font-semibold text-blue-900 mb-1">
                    💡 نصيحة: سنحاول الحصول على موقعك تلقائياً
                  </h3>
                  <p className="text-xs text-blue-700">
                    عند فتح هذه الصفحة لأول مرة، سيطلب المتصفح إذن الوصول لموقعك.
                    <strong> اضغط "السماح" </strong>
                    لتعبئة الإحداثيات تلقائياً في كل مرة! 🚀
                  </p>
                </div>
              </div>
            </div>
          )}
          
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">رقم البلاغ *</label>
                <input type="text" required value={formData.report_number} onChange={(e) => setFormData({...formData, report_number: e.target.value})} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">تاريخ استلام البلاغ *</label>
                <input type="date" required value={formData.created_at} onChange={(e) => setFormData({...formData, created_at: e.target.value})} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">رقم الرخصة *</label>
                <input type="text" required value={formData.license_number} onChange={(e) => setFormData({...formData, license_number: e.target.value})} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">نوع البلاغ *</label>
                <select required value={formData.report_type} onChange={(e) => setFormData({...formData, report_type: e.target.value})} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="ترابي">ترابي</option>
                  <option value="بلاط">بلاط</option>
                  <option value="أسفلت">أسفلت</option>
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">حالة البلاغ *</label>
                <select required value={formData.status} onChange={(e) => setFormData({...formData, status: e.target.value})} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="تم الإصلاح">تم الإصلاح</option>
                  <option value="تم الإصلاح-ومتبقي الأسفلت">تم الإصلاح-ومتبقي الأسفلت</option>
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">المحافظة *</label>
                <select required value={formData.governorate} onChange={(e) => {
                  const selectedGov = e.target.value;
                  // تحديد المشروع تلقائياً حسب المحافظة
                  let autoProject = '';
                  for (const [project, govs] of Object.entries(PROJECT_GOVERNORATES)) {
                    if (govs.includes(selectedGov)) {
                      autoProject = project;
                      break;
                    }
                  }
                  setFormData({...formData, governorate: selectedGov, project: autoProject});
                }} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="">اختر المحافظة</option>
                  {availableGovernorates.map(gov => (
                    <option key={gov} value={gov}>{gov}</option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 mt-1">سيتم تحديد المشروع تلقائياً حسب المحافظة</p>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">العمق بالسنتيمتر *</label>
                <input type="number" step="0.01" required value={formData.depth_meters} onChange={(e) => setFormData({...formData, depth_meters: e.target.value})} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="مثال: 150" />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">القطر بالملي *</label>
                <input type="number" step="0.01" required value={formData.diameter_mm} onChange={(e) => setFormData({...formData, diameter_mm: e.target.value})} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <label className="block text-sm font-medium text-gray-700">اسم المقاول *</label>
                  <button
                    type="button"
                    onClick={() => window.open('/contractors', '_blank')}
                    style={{
                      backgroundColor: '#10b981',
                      color: 'white',
                      padding: '4px 12px',
                      borderRadius: '6px',
                      fontSize: '12px',
                      border: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    ➕ إضافة مقاول
                  </button>
                </div>
                <select 
                  required 
                  value={formData.contractor} 
                  onChange={(e) => setFormData({...formData, contractor: e.target.value})} 
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">اختر المقاول</option>
                  {contractors.length === 0 ? (
                    <option value="" disabled>لا توجد مقاولين في هذا المشروع</option>
                  ) : (
                    contractors.map(contractor => (
                      <option key={contractor.id} value={contractor.name}>
                        {contractor.name}
                      </option>
                    ))
                  )}
                </select>
                {contractors.length === 0 && (
                  <p className="text-xs text-orange-600 mt-1">
                    ⚠️ لم يتم إضافة مقاولين لهذا المشروع بعد. اضغط &quot;➕ إضافة مقاول&quot; للإضافة.
                  </p>
                )}
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">تاريخ الإغلاق (اختياري)</label>
                <input type="date" value={formData.closed_at} onChange={(e) => setFormData({...formData, closed_at: e.target.value})} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                <p className="text-xs text-gray-500 mt-1">اترك فارغاً إذا لم يتم الإغلاق بعد</p>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">خط العرض (Latitude)</label>
                <div className="flex gap-2">
                  <input 
                    type="text" 
                    placeholder="24.7136" 
                    value={formData.latitude} 
                    onChange={(e) => {
                      const value = e.target.value;
                      // السماح بالأرقام والنقطة والإشارة السالبة فقط
                      if (value === '' || /^-?\d*\.?\d*$/.test(value)) {
                        setFormData({...formData, latitude: value});
                      }
                    }}
                    className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" 
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (navigator.geolocation) {
                        const button = document.activeElement;
                        button.disabled = true;
                        button.innerHTML = '⏳ جاري الحصول...';
                        
                        navigator.geolocation.getCurrentPosition(
                          (position) => {
                            const lat = position.coords.latitude.toFixed(6);
                            const lon = position.coords.longitude.toFixed(6);
                            setFormData({
                              ...formData,
                              latitude: lat,
                              longitude: lon
                            });
                            button.disabled = false;
                            button.innerHTML = '📍 الموقع الحالي';
                            
                            // عرض رسالة نجاح
                            setLocationSuccess(true);
                            setTimeout(() => setLocationSuccess(false), 4000);
                          },
                          (error) => {
                            button.disabled = false;
                            button.innerHTML = '📍 الموقع الحالي';
                            
                            let errorMsg = '';
                            let instructions = '';
                            
                            if (error.code === 1) {
                              errorMsg = '🔒 تم رفض الإذن للوصول إلى الموقع';
                              instructions = '\n\n📱 للسماح بالوصول:\n\n' +
                                '1️⃣ اضغط على أيقونة 🔒 بجانب عنوان الموقع\n' +
                                '2️⃣ اختر "إعدادات الموقع" أو "الأذونات"\n' +
                                '3️⃣ اسمح بالوصول للموقع\n' +
                                '4️⃣ أعد تحميل الصفحة وحاول مرة أخرى';
                            } else if (error.code === 2) {
                              errorMsg = '📍 الموقع غير متاح حالياً';
                              instructions = '\n\nتأكد من:\n• تفعيل GPS على جهازك\n• الاتصال بالإنترنت';
                            } else if (error.code === 3) {
                              errorMsg = '⏱️ انتهى وقت الطلب';
                              instructions = '\n\nحاول مرة أخرى';
                            }
                            
                            toast.error(errorMsg + instructions);
                          },
                          {
                            enableHighAccuracy: false,
                            timeout: 15000,
                            maximumAge: 30000
                          }
                        );
                      } else {
                        toast.warning('❌ المتصفح لا يدعم تحديد الموقع\n\nيرجى إدخال الإحداثيات يدوياً');
                      }
                    }}
                    className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium transition-colors whitespace-nowrap"
                    title="اضغط للحصول على موقعك الحالي"
                  >
                    📍 الموقع الحالي
                  </button>
                </div>
                <p className="text-xs text-gray-500 mt-1">الإحداثيات - اختياري (يمكن إدخالها يدوياً أو الحصول عليها تلقائياً)</p>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">خط الطول (Longitude)</label>
                <input 
                  type="text" 
                  placeholder="46.6753" 
                  value={formData.longitude} 
                  onChange={(e) => {
                    const value = e.target.value;
                    // السماح بالأرقام والنقطة والإشارة السالبة فقط
                    if (value === '' || /^-?\d*\.?\d*$/.test(value)) {
                      setFormData({...formData, longitude: value});
                    }
                  }}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" 
                />
                <p className="text-xs text-gray-500 mt-1">الإحداثيات - اختياري (يتم تعبئتها تلقائياً عند الضغط على &quot;الموقع الحالي&quot;)</p>
              </div>
              
              {/* رسالة نجاح الموقع */}
              {locationSuccess && (
                <div className="md:col-span-2 bg-green-50 border border-green-200 rounded-lg p-3 flex items-center gap-2 animate-pulse">
                  <span className="text-green-500 text-xl">✅</span>
                  <span className="text-green-700 text-sm font-medium">
                    تم الحصول على موقعك الحالي تلقائياً!
                  </span>
                </div>
              )}
              
              <div className="md:col-span-2 grid grid-cols-2 gap-4">
                <label className="flex items-center space-x-2 space-x-reverse cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={formData.asphalt_license_issued} 
                    onChange={(e) => setFormData({...formData, asphalt_license_issued: e.target.checked})} 
                    className="w-5 h-5 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                  />
                  <span className="text-sm font-medium text-gray-700">تم إصدار رخصة الأسفلت</span>
                </label>
              </div>
              
              {/* Notes / Remarks field */}
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  الملاحظات (اختياري)
                </label>
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({...formData, notes: e.target.value})}
                  rows="4"
                  placeholder="يمكنك إضافة أي ملاحظات على البلاغ..."
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-vertical"
                />
                <p className="text-xs text-gray-500 mt-1">ستظهر الملاحظات في وصف البلاغ وملف التصدير</p>
              </div>
              
              {/* Existing Images */}
              {id && existingImages.length > 0 && (
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">الصور الحالية</label>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {existingImages.map((img, index) => (
                      <div key={index} className="relative group">
                        <img 
                          src={img} 
                          alt={`Image ${index + 1}`} 
                          className="w-full h-32 object-cover rounded-lg border border-gray-300"
                        />
                        <div className="absolute inset-0 bg-black bg-opacity-50 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const link = document.createElement('a');
                              link.href = img;
                              link.download = `image_${index + 1}.jpg`;
                              link.click();
                            }}
                            className="bg-blue-600 hover:bg-blue-700 text-white p-2 rounded"
                          >
                            ⬇️
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteExistingImage(index)}
                            className="bg-red-600 hover:bg-red-700 text-white p-2 rounded"
                          >
                            🗑️
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {id ? 'إضافة صور جديدة (سيتم الإضافة على الصور الحالية)' : 'رفع صور البلاغ'} (PDF, JPG, PNG)
                </label>
                <input 
                  type="file" 
                  multiple 
                  accept=".pdf,.jpg,.jpeg,.png" 
                  onChange={async (e) => {
                    const files = Array.from(e.target.files);
                    if (files.length === 0) return;
                    
                    // ⚡ ضغط الصور فوراً عند التحديد!
                    setCompressingImages(true);
                    setCompressionProgress(0);
                    
                    const compressedFiles = [];
                    for (let i = 0; i < files.length; i++) {
                      const file = files[i];
                      
                      // تحديث التقدم
                      setCompressionProgress(Math.round(((i + 1) / files.length) * 100));
                      
                      // ضغط الصورة
                      const compressed = await compressImage(file);
                      compressedFiles.push(compressed);
                    }
                    
                    setImages(compressedFiles);
                    setCompressingImages(false);
                    toast.success(`✅ تم ضغط ${files.length} صورة بنجاح!`);
                  }} 
                  disabled={compressingImages}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed" 
                />
                
                {/* مؤشر ضغط الصور */}
                {compressingImages && (
                  <div className="mt-2 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-blue-700">⚡ جارِ ضغط الصور...</span>
                      <span className="text-sm font-bold text-blue-700">{compressionProgress}%</span>
                    </div>
                    <div className="w-full bg-blue-200 rounded-full h-2.5">
                      <div 
                        className="bg-blue-600 h-2.5 rounded-full transition-all duration-300" 
                        style={{ width: `${compressionProgress}%` }}
                      ></div>
                    </div>
                  </div>
                )}
                
                {/* زر الكاميرا تحت حقل رفع الصور */}
                <button
                  type="button"
                  onClick={captureFromCamera}
                  className="w-full mt-3 px-4 py-3 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium transition-colors flex items-center justify-center gap-2 shadow-md"
                  title="التقاط صورة من الكاميرا"
                >
                  <span className="text-2xl">📸</span>
                  <span>التقاط صورة من الكاميرا</span>
                </button>
                
                <div className="mt-2 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                  <p className="text-xs text-blue-800 font-medium">🔄 الضغط التلقائي للصور</p>
                  <p className="text-xs text-blue-600 mt-1">سيتم ضغط الصور تلقائياً إلى حد أقصى 3 ميجابايت لتسريع التحميل والعرض</p>
                  <p className="text-xs text-blue-600 mt-1">📸 يمكنك التقاط الصور مباشرة من الكاميرا مع إضافة معلومات البلاغ عليها تلقائياً</p>
                  <p className="text-xs text-green-700 mt-1 font-medium">✓ المعلومات على الصورة: رقم البلاغ، المحافظة، الحي، الإحداثيات، اسمك، التاريخ والوقت</p>
                </div>
                {images.length > 0 && (
                  <p className="text-xs text-green-600 mt-2 font-medium">✓ {images.length} صورة محددة - سيتم ضغطها تلقائياً عند الحفظ</p>
                )}
              </div>
            </div>
            
            <div className="flex gap-4">
              <button type="submit" disabled={loading} className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg font-medium transition-colors disabled:opacity-50">
                {loading ? 'جاري الحفظ...' : id ? 'تحديث البلاغ' : 'حفظ البلاغ'}
              </button>
              <button type="button" onClick={() => navigate('/reports')} className="bg-gray-500 hover:bg-gray-600 text-white px-6 py-3 rounded-lg font-medium transition-colors">
                إلغاء
              </button>
            </div>
          </form>
        </div>
      </div>
    </Layout>
  );
}

export default ReportForm;
