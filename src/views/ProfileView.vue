<template>
  <main class="profile-page">
    <h1>个人中心</h1>
    <div class="profile-container">
      <aside>
        <div class="identity">
          <button type="button" class="avatar-wrapper" aria-label="更换头像" @click="triggerAvatarUpload">
            <img v-if="userInfo.avatar" :src="userInfo.avatar" alt="" />
            <span v-else>{{ (userInfo.nickname || userInfo.username || 'U').charAt(0).toUpperCase() }}</span>
            <el-icon><Camera /></el-icon>
          </button>
          <div><strong>{{ userInfo.nickname || userInfo.username }}</strong><small>@{{ userInfo.username }}</small></div>
        </div>
        <nav aria-label="个人中心">
          <button v-for="item in sections" :key="item.id" type="button" :class="{active:section===item.id}"
            :aria-current="section===item.id?'page':undefined" @click="section=item.id">
            <el-icon><component :is="item.icon" /></el-icon>{{ item.label }}
          </button>
        </nav>
      </aside>
      <div class="card">
        <input ref="avatarInput" hidden type="file" accept="image/*" @change="handleAvatarChange" />
        <AvatarCropper v-model="cropperVisible" :image-src="cropperImageSrc" @confirm="handleCropConfirm" />
        <WorkspaceSettings v-if="section==='workspace' || section==='keys'" :shortcut-mode="section==='keys'" />
        <section v-else-if="section==='profile'">
          <h2>个人资料</h2>
          <div class="avatar-tip"><el-button @click="triggerAvatarUpload">更换头像</el-button>支持 JPG、PNG，文件不超过 5 MB</div>
          <form class="form" @submit.prevent="handleUpdateProfile">
            <div class="form-group">
              <label>用户名</label>
              <input :value="userInfo.username" type="text" disabled />
            </div>
            <div class="form-group">
              <label>昵称</label>
              <input
                v-model="profileForm.nickname"
                type="text"
                placeholder="请输入昵称"
                maxlength="50"
              />
            </div>
            <div class="form-group">
              <label>邮箱</label>
              <input
                v-model="profileForm.email"
                type="email"
                placeholder="请输入邮箱"
                maxlength="100"
              />
            </div>
            <div class="form-group">
              <label>手机号</label>
              <input
                v-model="profileForm.phone"
                type="text"
                placeholder="请输入手机号"
                maxlength="20"
              />
            </div>
            <div class="form-group">
              <label>个人简介</label>
              <textarea
                v-model="profileForm.bio"
                rows="3"
                placeholder="写点什么介绍自己..."
                maxlength="500"
              ></textarea>
            </div>
            <div class="form-actions">
              <button type="submit" class="submit-btn" :disabled="profileLoading">
                {{ profileLoading ? '保存中...' : '保存资料' }}
              </button>
            </div>
          </form>
        </section>
        <section v-else class="password">
          <h2>修改密码</h2>
          <form class="form" @submit.prevent="handleChangePassword">
            <div class="form-group">
              <label>当前密码</label>
              <input
                v-model="passwordForm.old_password"
                type="password" autocomplete="current-password"
                placeholder="请输入当前密码"
                required
              />
            </div>
            <div class="form-group">
              <label>新密码</label>
              <input
                v-model="passwordForm.new_password"
                type="password" autocomplete="new-password"
                placeholder="至少6个字符"
                required
                minlength="6"
              />
            </div>
            <div class="form-group">
              <label>确认新密码</label>
              <input
                v-model="passwordForm.confirm_password"
                type="password" autocomplete="new-password"
                placeholder="请再次输入新密码"
                required
              />
            </div>
            <div v-if="passwordError" class="error-message">{{ passwordError }}</div>
            <div class="form-actions">
              <button type="submit" class="submit-btn" :disabled="passwordLoading">
                {{ passwordLoading ? '修改中...' : '修改密码' }}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  </main>
</template>
<script>
import { ref, reactive, onMounted, onDeactivated, watch, getCurrentInstance } from 'vue'
import { getUserProfile, updateUserProfile, changePassword, uploadAvatar } from '@/services/api.js'
import { Camera, Setting, Connection, User, Lock } from '@element-plus/icons-vue'
import WorkspaceSettings from '@/components/profile/WorkspaceSettings.vue'
import AvatarCropper from '@/components/AvatarCropper.vue'

export default {
  name: 'ProfileView',
  components: { AvatarCropper, Camera, WorkspaceSettings },
  setup() {
    const { proxy } = getCurrentInstance()
    const avatarInput = ref(null)

    const userInfo = reactive({
      username: '',
      nickname: '',
      avatar: '',
      email: '',
      phone: '',
      bio: ''
    })

    const profileForm = reactive({
      nickname: '',
      email: '',
      phone: '',
      bio: ''
    })

    const passwordForm = reactive({
      old_password: '',
      new_password: '',
      confirm_password: ''
    })

    const profileLoading = ref(false)
    const passwordLoading = ref(false)
    const passwordError = ref('')

    const section = ref('workspace')
    const clearPassword = () => {
      Object.assign(passwordForm, { old_password:'', new_password:'', confirm_password:'' })
      passwordError.value = ''
    }
    watch(section, clearPassword)
    onDeactivated(clearPassword)

    // 头像裁剪
    const cropperVisible = ref(false)
    const cropperImageSrc = ref('')

    // 获取用户信息
    const fetchUserInfo = async () => {
      try {
        const res = await getUserProfile()
        if (res.data.status === 'success') {
          const data = res.data.data
          userInfo.username = data.username || ''
          userInfo.nickname = data.nickname || ''
          userInfo.avatar = data.avatar || ''
          userInfo.email = data.email || ''
          userInfo.phone = data.phone || ''
          userInfo.bio = data.bio || ''
          profileForm.nickname = data.nickname || ''
          profileForm.email = data.email || ''
          profileForm.phone = data.phone || ''
          profileForm.bio = data.bio || ''
        }
      } catch (error) {
        console.error('获取用户信息失败:', error)
        proxy.$message.error({ message: '获取用户信息失败', offset: 60 })
      }
    }

    // 触发头像上传
    const triggerAvatarUpload = () => {
      avatarInput.value?.click()
    }

    // 选择头像文件 -> 进入裁剪
    const handleAvatarChange = (event) => {
      const file = event.target.files[0]
      if (!file) return

      // 文件类型校验
      if (!file.type.startsWith('image/')) {
        proxy.$message.warning({ message: '请选择图片文件', offset: 60 })
        event.target.value = ''
        return
      }

      // 文件大小校验（5MB）
      if (file.size > 5 * 1024 * 1024) {
        proxy.$message.warning({ message: '图片大小不能超过 5MB', offset: 60 })
        event.target.value = ''
        return
      }

      const reader = new FileReader()
      reader.onload = (e) => {
        cropperImageSrc.value = e.target.result
        cropperVisible.value = true
      }
      reader.readAsDataURL(file)
      event.target.value = ''
    }

    // 裁剪完成后上传
    const handleCropConfirm = async (blob) => {
      const file = new File([blob], 'avatar.jpg', { type: 'image/jpeg' })
      const formData = new FormData()
      formData.append('avatar', file)

      try {
        const res = await uploadAvatar(formData)
        if (res.data.status === 'success') {
          userInfo.avatar = res.data.data.url
          proxy.$message.success({ message: '头像上传成功', offset: 60 })
          window.dispatchEvent(new CustomEvent('login-success'))
        } else {
          proxy.$message.error({ message: res.data.message || '上传失败', offset: 60 })
        }
      } catch (error) {
        console.error('头像上传失败:', error)
        proxy.$message.error({ message: '头像上传失败，请稍后重试', offset: 60 })
      }
    }

    // 更新资料
    const handleUpdateProfile = async () => {
      profileLoading.value = true
      try {
        const res = await updateUserProfile({
          nickname: profileForm.nickname.trim() || undefined,
          email: profileForm.email.trim() || undefined,
          phone: profileForm.phone.trim() || undefined,
          bio: profileForm.bio.trim() || undefined
        })
        if (res.data.status === 'success') {
          userInfo.nickname = profileForm.nickname.trim()
          userInfo.email = profileForm.email.trim()
          userInfo.phone = profileForm.phone.trim()
          userInfo.bio = profileForm.bio.trim()
          proxy.$message.success({ message: '资料保存成功', offset: 60 })
          // 通知导航栏更新用户信息
          window.dispatchEvent(new CustomEvent('login-success'))
        } else {
          proxy.$message.error({ message: res.data.message || '保存失败', offset: 60 })
        }
      } catch (error) {
        console.error('保存资料失败:', error)
        proxy.$message.error({ message: '保存失败，请稍后重试', offset: 60 })
      } finally {
        profileLoading.value = false
      }
    }

    // 修改密码
    const handleChangePassword = async () => {
      passwordError.value = ''

      if (passwordForm.new_password !== passwordForm.confirm_password) {
        passwordError.value = '两次输入的新密码不一致'
        return
      }

      if (passwordForm.new_password.length < 6) {
        passwordError.value = '新密码至少6个字符'
        return
      }

      passwordLoading.value = true
      try {
        const res = await changePassword({
          old_password: passwordForm.old_password,
          new_password: passwordForm.new_password
        })
        if (res.data.status === 'success') {
          proxy.$message.success({ message: '密码修改成功，请重新登录', offset: 60 })
          passwordForm.old_password = ''
          passwordForm.new_password = ''
          passwordForm.confirm_password = ''
        } else {
          passwordError.value = res.data.message || '修改失败'
        }
      } catch (error) {
        console.error('修改密码失败:', error)
        if (error.response && error.response.data?.message) {
          passwordError.value = error.response.data.message
        } else {
          passwordError.value = '修改失败，请稍后重试'
        }
      } finally {
        passwordLoading.value = false
      }
    }

    onMounted(() => {
      fetchUserInfo()
    })

    return {
      section,
      sections: [
        {id:'workspace',label:'工作偏好',icon:Setting},
        {id:'keys',label:'快捷键',icon:Connection},
        {id:'profile',label:'个人资料',icon:User},
        {id:'security',label:'账号安全',icon:Lock}
      ],
      avatarInput,
      userInfo,
      profileForm,
      passwordForm,
      profileLoading,
      passwordLoading,
      passwordError,
      cropperVisible,
      cropperImageSrc,
      triggerAvatarUpload,
      handleAvatarChange,
      handleCropConfirm,
      handleUpdateProfile,
      handleChangePassword
    }
  }
}
</script>
<style scoped>
.profile-page{max-width:1190px;margin:0 auto;color:#193254;padding:28px clamp(14px,3vw,42px) 48px}
h1{font-size:24px;letter-spacing:.5px;margin:0 0 21px}
.profile-container{display:grid;grid-template-columns:255px minmax(0,1fr);gap:22px;align-items:start}
aside,.card{background:white;border-radius:17px;border:1px solid #e1e8f4;box-shadow:0 5px 20px #172a5305;min-width:0}
aside{padding:14px}
.identity,.avatar-tip,nav button{display:flex;align-items:center;gap:12px}
.identity{padding:10px 6px 23px;border-bottom:1px solid #edf0f7;margin-bottom:13px;overflow-wrap:anywhere}
.identity strong{font-size:16px}
small{display:block;font-size:12px;color:#7889a3;margin-top:5px}
button{cursor:pointer;border:0;font:inherit}
.avatar-wrapper{position:relative;flex:none;width:54px;height:54px;border-radius:50%;background:#e5edff;color:#315ad4;font-size:21px;font-weight:600}
.avatar-wrapper img{display:block;width:100%;height:100%;object-fit:cover;border-radius:inherit}
.avatar-wrapper i{position:absolute;right:-2px;bottom:-2px;border-radius:50%;width:23px;height:23px;border:2px solid white;color:white;font-size:13px;background:#4369de}
nav{display:grid;gap:5px}
nav button{background:transparent;padding:14px 17px;color:#4e627e;font-size:14px;border-radius:10px}
nav button:hover{background:#f7f9fd}
nav button.active{background:#edf3ff;color:#2956de;font-weight:600}
nav i{font-size:18px}
.card{padding:28px 32px}
h2{font-size:20px;margin:0 0 20px}
.avatar-tip{font-size:13px;color:#687c98;margin-bottom:22px;flex-wrap:wrap}
.form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}
.form-group{display:grid;gap:7px;font-size:14px;min-width:0}
.form-group:has(textarea),.form-actions{grid-column:1/-1}
.password .form{max-width:460px;grid-template-columns:100%}
input,textarea{background:white;width:100%;border:1px solid #dbe3f0;border-radius:8px;padding:11px 13px;font:inherit;color:#22385c;resize:vertical}
input:focus,textarea:focus{outline:2px solid #416cef44;border-color:#496fe3}
input:disabled{background:#f6f8fc;color:#8796ad}
.submit-btn{padding:10px 20px;font-size:14px;border-radius:8px;background:#345fe4;color:white}
.submit-btn:disabled{opacity:.6;cursor:wait}
.error-message{color:#bb3434;font-size:13px}
@media(max-width:820px){
 .profile-container{grid-template-columns:minmax(0,1fr);gap:14px}
 .card{padding:20px 16px}
 nav{grid-template-columns:repeat(4,1fr)}
 nav button{flex-direction:column;gap:5px;padding:9px 0;font-size:13px}
 .identity{padding:0 5px 12px}
 .form{grid-template-columns:100%}
}
</style>
