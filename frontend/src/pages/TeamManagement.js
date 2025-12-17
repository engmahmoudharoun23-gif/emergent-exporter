import React, { useState, useEffect } from 'react';
import axios from 'axios';
import Layout from '../components/Layout';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function TeamManagement({ user, onLogout }) {
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [selectedProject, setSelectedProject] = useState(''); // فلتر المشروع للـ Admin
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    position: '',
    project: user.projects && user.projects.length > 0 ? user.projects[0] : ''
  });

  useEffect(() => {
    fetchTeams();
  }, [selectedProject]); // إعادة جلب البيانات عند تغيير المشروع

  const fetchTeams = async () => {
    setLoading(true);
    try {
      // إضافة query parameter للمشروع إذا كان Admin وتم اختيار مشروع
      const url = user.role === 'admin' && selectedProject 
        ? `${API}/team-members?project=${encodeURIComponent(selectedProject)}`
        : `${API}/team-members`;
      const response = await axios.get(url);
      setTeams(response.data);
    } catch (error) {
      console.error('Failed to fetch teams:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (editingMember) {
        // تحديث عضو موجود
        await axios.put(`${API}/team-members/${editingMember.id}`, formData);
        alert('تم تحديث عضو الفريق بنجاح');
      } else {
        // إضافة عضو جديد
        await axios.post(`${API}/team-members`, formData);
        alert('تم إضافة عضو الفريق بنجاح');
      }
      setShowAddMember(false);
      setEditingMember(null);
      setFormData({ name: '', phone: '', position: '', project: user.projects && user.projects.length > 0 ? user.projects[0] : '' });
      fetchTeams();
    } catch (error) {
      console.error('Failed to save member:', error);
      alert(error.response?.data?.detail || 'حدث خطأ في حفظ عضو الفريق');
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (member) => {
    setEditingMember(member);
    setFormData({
      name: member.name,
      phone: member.phone,
      position: member.position,
      project: member.project
    });
    setShowAddMember(true);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا العضو؟')) return;
    try {
      await axios.delete(`${API}/team-members/${id}`);
      alert('تم حذف العضو بنجاح');
      fetchTeams();
    } catch (error) {
      console.error('Failed to delete member:', error);
      alert('حدث خطأ في حذف العضو');
    }
  };

  return (
    <Layout user={user} onLogout={onLogout}>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <h2 className="text-3xl font-bold text-gray-900">فريق العمل</h2>
          {/* زر إضافة عضو - للمسؤول والمستوى الأول فقط */}
          {user.can_create_subusers && (
            <button onClick={() => setShowAddMember(true)} className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg font-medium transition-colors">
              + إضافة عضو
            </button>
          )}
        </div>

        {/* فلتر المشروع - للـ Admin فقط */}
        {user.role === 'admin' && (
          <div className="bg-white rounded-lg shadow p-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">تصفية حسب المشروع:</label>
            <select 
              value={selectedProject} 
              onChange={(e) => setSelectedProject(e.target.value)}
              className="w-full md:w-1/2 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">جميع المشاريع</option>
              <option value="مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط">المشروع الغربي</option>
              <option value="مشروع إصلاح أعمال المحافظات الشمالية - القطاع الأوسط">المشروع الشمالي</option>
              <option value="مشروع إصلاح أعمال المحافظات الجنوبية - القطاع الأوسط">المشروع الجنوبي</option>
            </select>
          </div>
        )}

        {/* Add Member Form */}
        {showAddMember && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 w-full max-w-2xl">
              <h3 className="text-2xl font-bold mb-4">{editingMember ? 'تعديل عضو فريق' : 'إضافة عضو فريق'}</h3>
              <form onSubmit={handleAddMember} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">الاسم *</label>
                  <input required type="text" value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})} className="w-full px-4 py-2 border border-gray-300 rounded-lg" placeholder="اسم العضو" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">رقم الهاتف *</label>
                  <input required type="tel" value={formData.phone} onChange={(e) => setFormData({...formData, phone: e.target.value})} className="w-full px-4 py-2 border border-gray-300 rounded-lg" placeholder="05xxxxxxxx" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">الوظيفة *</label>
                  <input required type="text" value={formData.position} onChange={(e) => setFormData({...formData, position: e.target.value})} className="w-full px-4 py-2 border border-gray-300 rounded-lg" placeholder="مهندس، مشرف، فني..." />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">المشروع *</label>
                  <select required value={formData.project} onChange={(e) => setFormData({...formData, project: e.target.value})} className="w-full px-4 py-2 border border-gray-300 rounded-lg">
                    <option value="">اختر المشروع</option>
                    <option value="مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط">المشروع الغربي</option>
                    <option value="مشروع إصلاح أعمال المحافظات الشمالية - القطاع الأوسط">المشروع الشمالي</option>
                    <option value="مشروع إصلاح أعمال المحافظات الجنوبية - القطاع الأوسط">المشروع الجنوبي</option>
                  </select>
                </div>
                <div className="flex gap-3 justify-end pt-4">
                  <button type="button" onClick={() => setShowAddMember(false)} className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50">إلغاء</button>
                  <button type="submit" disabled={loading} className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">حفظ</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Team Members Table */}
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">الاسم</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">رقم الهاتف</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">الوظيفة</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">المشروع</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">إجراءات</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {loading ? (
                <tr><td colSpan="5" className="px-6 py-4 text-center text-gray-500">جاري التحميل...</td></tr>
              ) : teams.length === 0 ? (
                <tr><td colSpan="5" className="px-6 py-4 text-center text-gray-500">لا يوجد أعضاء فريق</td></tr>
              ) : (
                teams.map(member => (
                  <tr key={member.id}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{member.name}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{member.phone}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{member.position}</td>
                    <td className="px-6 py-4 text-sm text-gray-900">{member.project}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm space-x-2 space-x-reverse">
                      <button onClick={() => handleEdit(member)} className="text-blue-600 hover:text-blue-900">تعديل</button>
                      <button onClick={() => handleDelete(member.id)} className="text-red-600 hover:text-red-900">حذف</button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Layout>
  );
}

export default TeamManagement;
